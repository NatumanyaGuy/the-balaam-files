import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { variables } from '../../env';

const schema = (name: keyof typeof variables) => variables[name].schema as v.GenericSchema;

describe('env schemas', () => {
	it('defaults the PocketBase URL', () => {
		expect(v.parse(schema('POCKETBASE_URL'), undefined)).toBe('http://127.0.0.1:8090');
	});

	it('rejects an invalid PocketBase URL', () => {
		expect(v.safeParse(schema('POCKETBASE_URL'), 'not a url').success).toBe(false);
	});

	it('treats secrets as optional', () => {
		expect(v.parse(schema('GROQ_API_KEY'), undefined)).toBe('');
	});
});
