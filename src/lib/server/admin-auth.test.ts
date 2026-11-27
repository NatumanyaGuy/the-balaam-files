import { describe, expect, it } from 'vitest';
import { requiresAdmin } from './admin-auth.ts';

describe('requiresAdmin', () => {
	it.each([
		['/admin', true],
		['/admin/', true],
		['/admin/ingest', true],
		['/admin/review/abc', true],
		['/admin/login', false],
		['/admin/login/', false],
		['/', false],
		['/map', false],
		['/administrator', false],
		['/district/admin', false]
	])('%s -> %s', (path, expected) => {
		expect(requiresAdmin(path)).toBe(expected);
	});
});
