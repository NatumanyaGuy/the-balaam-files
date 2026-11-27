import * as v from 'valibot';
import { schemaFor, type ChatMessage, type ChatResult } from './groq.ts';
import { ExtractionError } from './llm-extract.ts';
import { truncateForModel } from './prompt.ts';
import { StoryExtraction } from './story-extraction-schema.ts';
import { buildStoryMessages } from './story-prompt.ts';
import { validateStory, type StoryWarning } from './validate-story.ts';

export const STORY_SCHEMA_NAME = 'balaam_story';
export const storyJsonSchema = () => schemaFor(StoryExtraction);

export type ChatFn = (messages: ChatMessage[]) => Promise<ChatResult>;

export interface StoryProposal {
	data: StoryExtraction;
	warnings: StoryWarning[];
	truncated: boolean;
	model: string;
	attempts: number;
}

function describeIssues(issues: v.BaseIssue<unknown>[]): string {
	return issues
		.slice(0, 6)
		.map((i) => `- ${i.path?.map((p) => String(p.key)).join('.') || '(root)'}: ${i.message}`)
		.join('\n');
}

/** Ask the model for the seven story fields; validate; retry once with the problems listed. */
export async function extractStory(opts: {
	text: string;
	meta: { title: string; outlet: string; publishedAt: string | null };
	chat: ChatFn;
}): Promise<StoryProposal> {
	const { truncated } = truncateForModel(opts.text);
	let retryNote: string | undefined;
	let lastProblem = 'The AI returned an answer that did not match the required format.';

	for (let attempt = 1; attempt <= 2; attempt++) {
		const result = await opts.chat(buildStoryMessages(opts.text, opts.meta, retryNote));
		let parsed: unknown;
		try {
			parsed = JSON.parse(result.content);
		} catch {
			retryNote = 'The answer was not valid JSON.';
			lastProblem = 'The AI returned text that was not valid JSON.';
			continue;
		}
		const check = v.safeParse(StoryExtraction, parsed);
		if (!check.success) {
			retryNote = describeIssues(check.issues);
			lastProblem = `The AI answer did not match the required format:\n${retryNote}`;
			continue;
		}
		const { data, warnings } = validateStory(check.output, opts.text, { outlet: opts.meta.outlet });
		return { data, warnings, truncated, model: result.model, attempts: attempt };
	}
	throw new ExtractionError(lastProblem);
}
