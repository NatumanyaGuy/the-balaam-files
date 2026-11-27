import type PocketBase from 'pocketbase';
import * as v from 'valibot';
import {
	articleFromPaste,
	countWords,
	extractArticle,
	type ExtractedArticle
} from './extract.ts';
import { FetchError, fetchPage } from './fetch.ts';
import { BlockedUrlError, assertUrlAllowed } from './ssrf.ts';
import { textCache } from './text-cache.ts';
import { canonicalizeUrl } from './url.ts';

/** Fewer words than this from a fetched page usually means a paywall or script-rendered page. */
export const MIN_FETCHED_WORDS = 120;
/** Pasted text shorter than this is not an article. */
export const MIN_PASTED_WORDS = 40;
export const MAX_PASTED_CHARS = 200_000;

export const ArticleMeta = v.object({
	title: v.string(),
	outlet: v.string(),
	publishedAt: v.nullable(v.string()),
	canonicalUrl: v.string(),
	wordCount: v.number(),
	textHash: v.string(),
	mode: v.picklist(['url', 'pasted'])
});
export type ArticleMeta = v.InferOutput<typeof ArticleMeta>;

const ACTIVE_STATES = ['queued', 'fetched', 'extracted', 'in_review'];

export type SubmitResult =
	| { ok: true; jobId: string }
	| { ok: false; message: string; jobId?: string; needsPaste?: boolean };

function metaOf(a: ExtractedArticle, mode: 'url' | 'pasted'): ArticleMeta {
	return {
		title: a.title,
		outlet: a.outlet,
		publishedAt: a.publishedAt,
		canonicalUrl: a.canonicalUrl,
		wordCount: a.wordCount,
		textHash: a.textHash,
		mode
	};
}

async function findDuplicate(
	pb: PocketBase,
	canonicalUrl: string,
	ignoreJobId?: string
): Promise<string | null> {
	const article = await pb
		.collection('articles')
		.getFirstListItem(pb.filter('url = {:u}', { u: canonicalUrl }), { fields: 'id' })
		.catch(() => null);
	if (article) return 'That article has already been ingested.';

	const stateFilter = ACTIVE_STATES.map((s) => `state = "${s}"`).join(' || ');
	const job = await pb
		.collection('ingest_jobs')
		.getFirstListItem(pb.filter(`url = {:u} && (${stateFilter})`, { u: canonicalUrl }), {
			fields: 'id'
		})
		.catch(() => null);
	if (job && job.id !== ignoreJobId) return 'That link is already in the queue.';
	return null;
}

function describeFetchError(e: unknown): string {
	if (e instanceof FetchError) {
		if (e.code === 'http_error' && (e.status === 401 || e.status === 402 || e.status === 403)) {
			return `The site refused access (HTTP ${e.status}). It may be paywalled or block automated requests.`;
		}
		return e.message;
	}
	return 'Something went wrong while fetching the page.';
}

/** Fetch a URL, extract text and metadata, and record the outcome on an ingest job. */
export async function submitUrl(pb: PocketBase, rawUrl: string, retryJobId?: string): Promise<SubmitResult> {
	const url = canonicalizeUrl(rawUrl);
	if (!url) return { ok: false, message: 'Enter a full link starting with http:// or https://.' };

	// Reject unsafe targets up front, without creating a job. Redirect hops and
	// DNS results are checked again at fetch time.
	try {
		assertUrlAllowed(new URL(url));
	} catch (e) {
		if (e instanceof BlockedUrlError) return { ok: false, message: e.message };
		throw e;
	}

	const dup = await findDuplicate(pb, url, retryJobId);
	if (dup) return { ok: false, message: dup };

	// Reuse a previously failed job for the same link instead of piling up duplicates.
	let jobId = retryJobId;
	if (!jobId) {
		const failed = await pb
			.collection('ingest_jobs')
			.getFirstListItem(pb.filter('url = {:u} && state = "failed"', { u: url }), { fields: 'id' })
			.catch(() => null);
		jobId = failed?.id;
	}
	const job = jobId
		? await pb.collection('ingest_jobs').update(jobId, { state: 'queued', error: '', extraction: null })
		: await pb.collection('ingest_jobs').create({ url, mode: 'url', state: 'queued' });

	const fail = async (message: string): Promise<SubmitResult> => {
		await pb.collection('ingest_jobs').update(job.id, { state: 'failed', error: message.slice(0, 1000) });
		return { ok: false, message, jobId: job.id, needsPaste: true };
	};

	let article: ExtractedArticle;
	try {
		const page = await fetchPage(url);
		article = extractArticle(page.html, page.finalUrl);
	} catch (e) {
		return fail(describeFetchError(e));
	}

	if (article.wordCount < MIN_FETCHED_WORDS) {
		return fail(
			`Only ${article.wordCount} words could be extracted. The page may be paywalled or built with scripts. Paste the text instead.`
		);
	}

	textCache.set(job.id, article.text);
	await pb.collection('ingest_jobs').update(job.id, {
		mode: 'url',
		state: 'fetched',
		error: '',
		extraction: { meta: metaOf(article, 'url') }
	});
	return { ok: true, jobId: job.id };
}

export interface PasteInput {
	jobId?: string;
	url: string;
	text: string;
	title?: string;
	outlet?: string;
	publishedAt?: string;
}

/** Paywall fallback: use text the admin pasted. The link is still required as the source. */
export async function submitPaste(pb: PocketBase, input: PasteInput): Promise<SubmitResult> {
	const url = canonicalizeUrl(input.url);
	if (!url) return { ok: false, message: 'Enter the article link. It is shown to readers as the source.' };
	if (input.text.length > MAX_PASTED_CHARS) {
		return { ok: false, message: 'That text is too long. Paste just the article.' };
	}
	if (countWords(input.text) < MIN_PASTED_WORDS) {
		return { ok: false, message: `Paste at least ${MIN_PASTED_WORDS} words of the article.` };
	}

	const dup = await findDuplicate(pb, url, input.jobId);
	if (dup) return { ok: false, message: dup };

	const article = articleFromPaste({ ...input, url });
	const body = {
		url,
		mode: 'pasted',
		state: 'fetched',
		error: '',
		extraction: { meta: metaOf(article, 'pasted') }
	};

	let job;
	if (input.jobId) {
		const existing = await pb
			.collection('ingest_jobs')
			.getOne(input.jobId, { fields: 'id,state' })
			.catch(() => null);
		if (!existing) return { ok: false, message: 'That job no longer exists.' };
		if (!['failed', 'fetched', 'queued'].includes(existing.state)) {
			return { ok: false, message: 'That job has already moved past this step.' };
		}
		job = await pb.collection('ingest_jobs').update(input.jobId, body);
	} else {
		job = await pb.collection('ingest_jobs').create(body);
	}

	textCache.set(job.id, article.text);
	return { ok: true, jobId: job.id };
}
