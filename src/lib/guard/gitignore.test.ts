import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ignoresPath } from './gitignore.ts';

describe('ignoresPath', () => {
	it.each(['.kiro', '.kiro/', '/.kiro', '.kiro/*', '.kiro/**', '.*', '*', '.k*'])('catches "%s"', (line) => {
		expect(ignoresPath(`node_modules\n${line}\n`, '.kiro/steering/product.md')).toBe(true);
	});

	it('is not fooled by comments, other folders or a negation', () => {
		expect(ignoresPath('# .kiro\nnode_modules\n.svelte-kit\n', '.kiro/hooks/x.json')).toBe(false);
		expect(ignoresPath('.kiro-cache\n', '.kiro/hooks/x.json')).toBe(false);
		expect(ignoresPath('.*\n!.kiro\n', '.kiro/hooks/x.json')).toBe(false);
	});
});

describe('this repository', () => {
	it('does not ignore .kiro', () => {
		const text = readFileSync(resolve(import.meta.dirname, '../../../.gitignore'), 'utf8');
		for (const p of ['.kiro', '.kiro/steering/product.md', '.kiro/hooks/svelte-check-on-save.json', '.kiro/specs/ontology-v2/tasks.md']) {
			expect(ignoresPath(text, p), p).toBe(false);
		}
	});
});
