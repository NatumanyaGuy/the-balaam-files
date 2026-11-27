/**
 * Bug condition exploration for the AnchorPop `position-visibility: anchors-visible` deprecation.
 * Fails while the library stylesheet still ships the deprecated value.
 * **Validates: Requirements 1.2, 2.2**
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const libCss = resolve(import.meta.dirname, '../../../node_modules/anchorpop/dist/AnchorPop.svelte');

describe('AnchorPop stylesheet (bug condition)', () => {
	it('does not declare position-visibility: anchors-visible', () => {
		const lines = readFileSync(libCss, 'utf8').split(/\r?\n/);
		const hits = lines
			.map((text, i) => ({ line: i + 1, text: text.trim() }))
			.filter((l) => l.text.includes('position-visibility: anchors-visible'));
		expect(hits).toEqual([]);
	});
});
