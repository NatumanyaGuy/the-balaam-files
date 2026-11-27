import { defineEnvVars } from '@sveltejs/kit/env';
import * as v from 'valibot';

/** Server-only configuration. All are optional so `bun run build` works without secrets. */
export const variables = defineEnvVars({
	POCKETBASE_URL: {
		description: 'Base URL of the PocketBase server',
		schema: v.optional(v.pipe(v.string(), v.url()), 'http://127.0.0.1:8090')
	},
	PB_SUPERUSER_EMAIL: {
		description: 'PocketBase superuser email, used for admin login and the ingester',
		schema: v.optional(v.string(), '')
	},
	PB_SUPERUSER_PASSWORD: {
		description: 'PocketBase superuser password',
		schema: v.optional(v.string(), '')
	},
	GROQ_API_KEY: {
		description: 'Groq API key for article extraction',
		schema: v.optional(v.string(), '')
	},
	GROQ_MODEL: {
		description: 'Groq model id. Must support JSON-schema structured output.',
		schema: v.optional(v.string(), 'openai/gpt-oss-120b')
	}
});
