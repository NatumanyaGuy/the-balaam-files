import type PocketBase from 'pocketbase';
import * as v from 'valibot';
import { GroqError, groqStructured, type GroqConfig } from './groq.ts';
import {
	EXTRACTION_SCHEMA_NAME,
	ExtractionError,
	extractWithLlm,
	extractionJsonSchema,
	type ChatFn
} from './llm-extract.ts';
import { loadMatchIndex, matchExtraction, type JobMatches } from '../matching/service.ts';
import type { ExtractionWire } from './extraction-schema.ts';
import { ArticleMeta } from './service.ts';
import { textCache } from './text-cache.ts';

/** Matching problems must not lose a good extraction: store nothing and let the admin re-match. */
async function tryMatch(pb: PocketBase, data: ExtractionWire): Promise<JobMatches | null> {
	try {
		return matchExtraction(data, await loadMatchIndex(pb));
	} catch {
		return null;
	}
}

/** Recompute match suggestions for an extracted job (for example after new people were published). */
export async function rematchJob(pb: PocketBase, jobId: string): Promise<RunResult> {
	const job = await pb.collection('ingest_jobs').getOne(jobId).catch(() => null);
	if (!job) return { ok: false, message: 'That job no longer exists.' };
	const data = job.extraction?.llm?.data as ExtractionWire | undefined;
	if (!data) return { ok: false, message: 'Extract the article first.' };
	const matches = await tryMatch(pb, data);
	if (!matches) return { ok: false, message: 'Could not load existing records to match against.' };
	await pb.collection('ingest_jobs').update(jobId, { matches });
	return { ok: true };
}

export type RunResult = { ok: true } | { ok: false; message: string };

/**
 * Run the AI extraction for a fetched job. The article text comes from the
 * in-memory cache, never from the database. On success the validated result is
 * stored beside the article details and the job moves to "extracted".
 */
export async function runExtractionForJob(
	pb: PocketBase,
	jobId: string,
	groq: Pick<GroqConfig, 'apiKey' | 'model'>,
	chatOverride?: ChatFn
): Promise<RunResult> {
	const job = await pb.collection('ingest_jobs').getOne(jobId).catch(() => null);
	if (!job) return { ok: false, message: 'That job no longer exists.' };
	if (!['fetched', 'extracted'].includes(job.state)) {
		return { ok: false, message: 'This job is not ready for extraction.' };
	}

	const parsed = v.safeParse(v.object({ meta: ArticleMeta }), job.extraction);
	if (!parsed.success) return { ok: false, message: 'This job has no article details. Fetch it again.' };
	const { meta } = parsed.output;

	const text = textCache.get(jobId);
	if (!text) {
		return {
			ok: false,
			message: 'The article text is no longer in memory. Fetch it again or paste it, then extract.'
		};
	}

	const schema = extractionJsonSchema();
	const chat: ChatFn =
		chatOverride ?? ((messages) => groqStructured(groq, messages, EXTRACTION_SCHEMA_NAME, schema));

	try {
		const result = await extractWithLlm({ text, meta, chat });
		const matches = await tryMatch(pb, result.data);
		await pb.collection('ingest_jobs').update(jobId, {
			matches,
			state: 'extracted',
			error: '',
			model: result.model,
			extraction: {
				meta,
				llm: {
					createdAt: new Date().toISOString(),
					truncated: result.truncated,
					attempts: result.attempts,
					usage: result.usage,
					warnings: result.warnings,
					data: result.data
				}
			}
		});
		return { ok: true };
	} catch (e) {
		const message =
			e instanceof GroqError || e instanceof ExtractionError
				? e.message
				: 'Extraction failed unexpectedly.';
		// Keep the job in its current state so the admin can simply try again.
		await pb.collection('ingest_jobs').update(jobId, { error: message.slice(0, 1000) });
		return { ok: false, message };
	}
}
