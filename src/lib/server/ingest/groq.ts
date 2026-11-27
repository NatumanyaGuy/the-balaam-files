import { toJsonSchema } from '@valibot/to-json-schema';
import type * as v from 'valibot';

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export class GroqError extends Error {
	constructor(
		public code: 'no_key' | 'auth' | 'rate_limited' | 'bad_request' | 'timeout' | 'server' | 'empty',
		message: string,
		public retryAfterSeconds?: number
	) {
		super(message);
		this.name = 'GroqError';
	}
}

type JsonObj = Record<string, unknown>;

/**
 * Groq's strict mode needs `additionalProperties: false` on every object and
 * every property listed as required. valibot's generator does not add the first,
 * so add it here (and drop the $schema key).
 */
export function strictify(schema: unknown): unknown {
	if (Array.isArray(schema)) return schema.map(strictify);
	if (schema && typeof schema === 'object') {
		const out: JsonObj = {};
		for (const [k, val] of Object.entries(schema as JsonObj)) {
			if (k === '$schema') continue;
			out[k] = strictify(val);
		}
		if (out.type === 'object' && out.properties) {
			out.additionalProperties = false;
			out.required = Object.keys(out.properties as JsonObj);
		}
		return out;
	}
	return schema;
}

export function schemaFor(schema: v.GenericSchema): unknown {
	return strictify(toJsonSchema(schema as never, { errorMode: 'ignore' }));
}

export interface GroqConfig {
	apiKey: string;
	model: string;
	fetchFn?: typeof fetch;
	timeoutMs?: number;
	/** Wait at most this long when told to retry after a rate limit. */
	maxRetryWaitSeconds?: number;
	sleep?: (ms: number) => Promise<void>;
}

export interface ChatResult {
	content: string;
	model: string;
	usage: { promptTokens: number; completionTokens: number } | null;
}

/** One structured-output chat completion. Retries once on a short rate-limit wait. */
export async function groqStructured(
	cfg: GroqConfig,
	messages: ChatMessage[],
	schemaName: string,
	jsonSchema: unknown
): Promise<ChatResult> {
	if (!cfg.apiKey) throw new GroqError('no_key', 'GROQ_API_KEY is not set.');
	const doFetch = cfg.fetchFn ?? fetch;
	const sleep = cfg.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
	const maxWait = cfg.maxRetryWaitSeconds ?? 20;

	const body = JSON.stringify({
		model: cfg.model,
		messages,
		temperature: 0,
		max_completion_tokens: 4000,
		reasoning_effort: 'low',
		response_format: {
			type: 'json_schema',
			json_schema: { name: schemaName, strict: true, schema: jsonSchema }
		}
	});

	for (let attempt = 0; attempt < 2; attempt++) {
		let res: Response;
		try {
			res = await doFetch('https://api.groq.com/openai/v1/chat/completions', {
				method: 'POST',
				headers: { authorization: `Bearer ${cfg.apiKey}`, 'content-type': 'application/json' },
				body,
				signal: AbortSignal.timeout(cfg.timeoutMs ?? 90_000)
			});
		} catch (e) {
			if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) {
				throw new GroqError('timeout', 'The AI service took too long to answer.');
			}
			throw new GroqError('server', 'Could not reach the AI service.');
		}

		if (res.status === 429) {
			const retryAfter = Number(res.headers.get('retry-after')) || 0;
			if (attempt === 0 && retryAfter > 0 && retryAfter <= maxWait) {
				await sleep(retryAfter * 1000);
				continue;
			}
			throw new GroqError(
				'rate_limited',
				retryAfter
					? `The AI service is rate limited. Try again in about ${Math.ceil(retryAfter)} seconds.`
					: 'The AI service is rate limited. Try again in a minute.',
				retryAfter || undefined
			);
		}
		if (res.status === 401 || res.status === 403) {
			throw new GroqError('auth', 'The Groq API key was rejected.');
		}
		if (!res.ok) {
			let detail = '';
			try {
				detail = ((await res.json()) as { error?: { message?: string } }).error?.message ?? '';
			} catch {
				/* ignore */
			}
			const kind = res.status >= 500 ? 'server' : 'bad_request';
			throw new GroqError(kind, `AI service error ${res.status}${detail ? `: ${detail.slice(0, 300)}` : ''}`);
		}

		const json = (await res.json()) as {
			model?: string;
			choices?: { message?: { content?: string | null }; finish_reason?: string }[];
			usage?: { prompt_tokens?: number; completion_tokens?: number };
		};
		const content = json.choices?.[0]?.message?.content;
		if (!content) throw new GroqError('empty', 'The AI service returned no content.');
		return {
			content,
			model: json.model ?? cfg.model,
			usage: json.usage
				? { promptTokens: json.usage.prompt_tokens ?? 0, completionTokens: json.usage.completion_tokens ?? 0 }
				: null
		};
	}
	throw new GroqError('rate_limited', 'The AI service is rate limited. Try again in a minute.');
}
