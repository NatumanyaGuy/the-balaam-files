import { ClientResponseError } from 'pocketbase';
import type PocketBase from 'pocketbase';
import { loadMatchIndex, matchNames, type NameMatches } from '../matching/service.ts';
import { GroqError, groqStructured, type GroqConfig } from './groq.ts';
import { articleFromPaste, countWords, extractArticle, outletFromHost, type ExtractedArticle } from './extract.ts';
import { STORY_SCHEMA_NAME, extractStory, storyJsonSchema, type ChatFn } from './extract-story.ts';
import { FetchError, fetchPage } from './fetch.ts';
import { ExtractionError } from './llm-extract.ts';
import { MAX_PASTED_CHARS, MIN_FETCHED_WORDS, MIN_PASTED_WORDS } from './service.ts';
import { BlockedUrlError, assertUrlAllowed } from './ssrf.ts';
import { textCache } from './text-cache.ts';
import { canonicalizeUrl } from './url.ts';
import type { StoryWarning } from './validate-story.ts';

/**
 * Story ingest (simplify-to-stories). A fetched or pasted article becomes a
 * DRAFT story; its text stays in memory only (textCache, keyed by story id).
 * Nothing here publishes.
 */

export interface ExistingStory {
	id: string;
	title: string;
	state: string;
}

export type SubmitStoryResult =
	| { ok: true; storyId: string }
	| { ok: false; message: string; existing?: ExistingStory; needsPaste?: boolean; url?: string };

const STATE_WORDS: Record<string, string> = { draft: 'a draft', published: 'published', retracted: 'retracted' };

export function duplicateMessage(e: ExistingStory): string {
	return `This link is already in the archive as “${e.title || 'untitled'}” (${STATE_WORDS[e.state] ?? e.state}). Open that story instead.`;
}

/** The story stored under this canonical URL, if any. */
export async function findStoryByUrl(pb: PocketBase, canonicalUrl: string): Promise<ExistingStory | null> {
	const r = await pb
		.collection('stories')
		.getFirstListItem(pb.filter('url = {:u}', { u: canonicalUrl }), { fields: 'id,title,state' })
		.catch(() => null);
	return r ? { id: r.id, title: r.title as string, state: r.state as string } : null;
}

/** PocketBase date for a day: "YYYY-MM-DD 00:00:00.000Z". Page timestamps are read in Kampala time. */
export function pbDay(value: string | null | undefined): string {
	if (!value) return '';
	if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value} 00:00:00.000Z`;
	const t = Date.parse(value);
	if (Number.isNaN(t)) return '';
	return `${new Date(t + 3 * 3_600_000).toISOString().slice(0, 10)} 00:00:00.000Z`;
}

function describeFetchError(e: unknown): string {
	if (e instanceof FetchError) {
		if (e.code === 'http_error' && (e.status === 401 || e.status === 402 || e.status === 403)) {
			return `The site refused access (HTTP ${e.status}). It may be paywalled or block automated requests. Paste the text instead.`;
		}
		return `${e.message} Paste the text instead.`;
	}
	return 'Something went wrong while fetching the page. Paste the text instead.';
}

async function createDraft(pb: PocketBase, url: string, a: ExtractedArticle): Promise<SubmitStoryResult> {
	const existing = await findStoryByUrl(pb, url);
	if (existing) return { ok: false, message: duplicateMessage(existing), existing };
	try {
		const story = await pb.collection('stories').create({
			url,
			title: (a.title || new URL(url).hostname).slice(0, 400),
			outlet: a.outlet.slice(0, 120),
			published_at: pbDay(a.publishedAt),
			image_url: a.image ?? '',
			source_type: 'independent_news',
			state: 'draft'
		});
		textCache.set(story.id, a.text);
		return { ok: true, storyId: story.id };
	} catch (e) {
		// Lost a race with another submit of the same link: the unique index caught it.
		if (e instanceof ClientResponseError && e.status === 400 && e.response?.data?.url) {
			const dup = await findStoryByUrl(pb, url);
			if (dup) return { ok: false, message: duplicateMessage(dup), existing: dup };
		}
		throw e;
	}
}

/** Fetch a link and create a draft story. A failed or too-short fetch creates nothing and asks for a paste. */
export async function submitStoryUrl(pb: PocketBase, rawUrl: string): Promise<SubmitStoryResult> {
	const url = canonicalizeUrl(rawUrl);
	if (!url) return { ok: false, message: 'Enter a full link starting with http:// or https://.' };
	try {
		assertUrlAllowed(new URL(url));
	} catch (e) {
		if (e instanceof BlockedUrlError) return { ok: false, message: e.message };
		throw e;
	}

	const existing = await findStoryByUrl(pb, url);
	if (existing) return { ok: false, message: duplicateMessage(existing), existing };

	let article: ExtractedArticle;
	try {
		const page = await fetchPage(url);
		article = extractArticle(page.html, page.finalUrl);
	} catch (e) {
		return { ok: false, message: describeFetchError(e), needsPaste: true, url };
	}
	if (article.wordCount < MIN_FETCHED_WORDS) {
		return {
			ok: false,
			message: `Only ${article.wordCount} words could be read. The page may be paywalled or built with scripts. Paste the text instead.`,
			needsPaste: true,
			url
		};
	}
	// Keep the link the admin gave (it is what readers will follow). The page's own
	// canonical link is checked too, so a mirror of a stored story is caught.
	if (article.canonicalUrl !== url) {
		const viaCanonical = await findStoryByUrl(pb, article.canonicalUrl);
		if (viaCanonical) return { ok: false, message: duplicateMessage(viaCanonical), existing: viaCanonical };
	}
	return createDraft(pb, url, article);
}

export interface StoryPasteInput {
	/** Re-supply text for an existing draft whose text expired. */
	storyId?: string;
	url: string;
	text: string;
	title?: string;
	outlet?: string;
	publishedAt?: string;
}

/** Paywall fallback. The link is still required: it is shown to readers as the source. */
export async function submitStoryPaste(pb: PocketBase, input: StoryPasteInput): Promise<SubmitStoryResult> {
	const url = canonicalizeUrl(input.url);
	if (!url) return { ok: false, message: 'Enter the article link. It is shown to readers as the source.' };
	if (input.text.length > MAX_PASTED_CHARS) return { ok: false, message: 'That text is too long. Paste just the article.', url };
	if (countWords(input.text) < MIN_PASTED_WORDS) {
		return { ok: false, message: `Paste at least ${MIN_PASTED_WORDS} words of the article.`, url };
	}
	const article = articleFromPaste({ ...input, url });

	if (input.storyId) {
		const story = await pb.collection('stories').getOne(input.storyId, { fields: 'id,url,state' }).catch(() => null);
		if (!story) return { ok: false, message: 'That story no longer exists.' };
		if (story.state !== 'draft') return { ok: false, message: 'Only drafts can be re-read.' };
		textCache.set(story.id, article.text);
		return { ok: true, storyId: story.id };
	}
	return createDraft(pb, url, article);
}

/** Fetch a draft's link again to refill the in-memory text (after a restart or 30 minutes). */
export async function refetchStory(pb: PocketBase, storyId: string): Promise<SubmitStoryResult> {
	const story = await pb.collection('stories').getOne(storyId, { fields: 'id,url,state,image_url' }).catch(() => null);
	if (!story) return { ok: false, message: 'That story no longer exists.' };
	if (story.state !== 'draft') return { ok: false, message: 'Only drafts can be re-read.' };
	const url = story.url as string;
	try {
		assertUrlAllowed(new URL(url));
		const page = await fetchPage(url);
		const article = extractArticle(page.html, page.finalUrl);
		if (article.wordCount < MIN_FETCHED_WORDS) {
			return { ok: false, message: `Only ${article.wordCount} words could be read. Paste the text instead.`, needsPaste: true, url };
		}
		textCache.set(story.id, article.text);
		// Fill the image only when the admin hasn't set (or cleared it to set) one.
		if (!story.image_url && article.image) await pb.collection('stories').update(story.id, { image_url: article.image });
		return { ok: true, storyId: story.id };
	} catch (e) {
		if (e instanceof BlockedUrlError) return { ok: false, message: e.message };
		return { ok: false, message: describeFetchError(e), needsPaste: true, url };
	}
}

export type RunStoryResult =
	| { ok: true; warnings: StoryWarning[]; matches: NameMatches; truncated: boolean; model: string }
	| { ok: false; message: string };

/**
 * Run the AI proposal for a draft and write it into the draft's fields. The
 * reviewer edits and approves; nothing is published here. Returns the warnings
 * and district suggestions (shown once; the wording check reruns on page load).
 */
export async function runStoryExtraction(
	pb: PocketBase,
	storyId: string,
	groq: Pick<GroqConfig, 'apiKey' | 'model'>,
	chatOverride?: ChatFn
): Promise<RunStoryResult> {
	const story = await pb.collection('stories').getOne(storyId).catch(() => null);
	if (!story) return { ok: false, message: 'That story no longer exists.' };
	if (story.state !== 'draft') return { ok: false, message: 'Only drafts can be extracted.' };
	const text = textCache.get(storyId);
	if (!text) return { ok: false, message: 'The article text is no longer in memory. Fetch the link again or paste the text, then extract.' };

	const outlet = (story.outlet as string) || outletFromHost(new URL(story.url as string).hostname);
	const schema = storyJsonSchema();
	const chat: ChatFn = chatOverride ?? ((messages) => groqStructured(groq, messages, STORY_SCHEMA_NAME, schema));

	let proposal;
	try {
		proposal = await extractStory({
			text,
			meta: { title: story.title as string, outlet, publishedAt: (story.published_at as string) || null },
			chat
		});
	} catch (e) {
		const message = e instanceof GroqError || e instanceof ExtractionError ? e.message : 'Extraction failed unexpectedly.';
		return { ok: false, message };
	}

	let matches: NameMatches = { selected: [], suggestions: [], unmatched: [] };
	let mentionedIds: string[] = [];
	try {
		const index = await loadMatchIndex(pb);
		matches = matchNames(proposal.data.districts, index);
		const counted = new Set(matches.selected.map((m) => m.id));
		// "Also named" keeps only confident matches; a district is never both counted and mentioned.
		mentionedIds = matchNames(proposal.data.mentioned_districts, index)
			.selected.map((m) => m.id)
			.filter((id) => !counted.has(id));
	} catch {
		matches = { selected: [], suggestions: [], unmatched: proposal.data.districts };
	}

	const d = proposal.data;
	await pb.collection('stories').update(storyId, {
		title: (d.title || (story.title as string)).slice(0, 400),
		outlet: (d.outlet ?? outlet).slice(0, 120),
		published_at: d.published_at ? pbDay(d.published_at) : story.published_at,
		action_date: pbDay(d.action_date),
		summary: d.summary,
		districts: matches.selected.map((m) => m.id),
		is_roundup: d.is_roundup && matches.selected.length > 1,
		mentioned_districts: mentionedIds,
		tags: d.tags,
		source_type: d.source_type
	});
	return { ok: true, warnings: proposal.warnings, matches, truncated: proposal.truncated, model: proposal.model };
}
