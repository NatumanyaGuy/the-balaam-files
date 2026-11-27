import * as v from 'valibot';
import { ExtractionWire } from './extraction-schema.ts';
import { schemaFor, type ChatMessage, type ChatResult } from './groq.ts';
import { MAX_INPUT_CHARS, buildMessages, truncateForModel } from './prompt.ts';
import type { ArticleMeta } from './service.ts';
import { validateExtraction, type ExtractionWarning } from './validate-extraction.ts';

export class ExtractionError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'ExtractionError';
	}
}

export interface LlmExtraction {
	data: ExtractionWire;
	warnings: ExtractionWarning[];
	truncated: boolean;
	inputChars: number;
	model: string;
	usage: { promptTokens: number; completionTokens: number } | null;
	attempts: number;
}

export type ChatFn = (messages: ChatMessage[]) => Promise<ChatResult>;

export const EXTRACTION_SCHEMA_NAME = 'balaam_article_extraction';
export const extractionJsonSchema = () => schemaFor(ExtractionWire);

function describeIssues(issues: v.BaseIssue<unknown>[]): string {
	return issues
		.slice(0, 6)
		.map((i) => `- ${i.path?.map((p) => String(p.key)).join('.') || '(root)'}: ${i.message}`)
		.join('\n');
}

/** Run the model, validate the answer against the schema, retry once with the problems listed. */
export async function extractWithLlm(opts: {
	text: string;
	meta: Pick<ArticleMeta, 'title' | 'outlet' | 'publishedAt'>;
	chat: ChatFn;
}): Promise<LlmExtraction> {
	const { truncated } = truncateForModel(opts.text);
	let retryNote: string | undefined;
	let lastProblem = 'The AI returned an answer that did not match the required format.';

	for (let attempt = 1; attempt <= 2; attempt++) {
		const result = await opts.chat(buildMessages(opts.text, opts.meta, retryNote));

		let parsed: unknown;
		try {
			parsed = JSON.parse(result.content);
		} catch {
			retryNote = 'The answer was not valid JSON.';
			lastProblem = 'The AI returned text that was not valid JSON.';
			continue;
		}

		const check = v.safeParse(ExtractionWire, parsed);
		if (!check.success) {
			retryNote = describeIssues(check.issues);
			lastProblem = `The AI answer did not match the required format:\n${retryNote}`;
			continue;
		}

		const { data, warnings } = validateExtraction(check.output, opts.text);
		return {
			data,
			warnings,
			truncated,
			inputChars: Math.min(opts.text.length, MAX_INPUT_CHARS),
			model: result.model,
			usage: result.usage,
			attempts: attempt
		};
	}
	throw new ExtractionError(lastProblem);
}
