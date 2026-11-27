import { describe, expect, it } from 'vitest';
import { Stage } from './enums.ts';
import { STAGE_DISPLAY } from './stage-display.ts';

describe('STAGE_DISPLAY', () => {
	it('has a non-empty label for every stage', () => {
		for (const stage of Stage.options) {
			expect(STAGE_DISPLAY[stage]?.label.length).toBeGreaterThan(0);
		}
	});

	it('has no entries for unknown stages', () => {
		expect(Object.keys(STAGE_DISPLAY).sort()).toEqual([...Stage.options].sort());
	});
});
