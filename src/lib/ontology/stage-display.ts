import type { Stage } from './enums.ts';

/** Display labels for each stage. Icons live in `stage-badge.svelte`. */
export const STAGE_DISPLAY: Record<Stage, { label: string }> = {
	reported: { label: 'Reported' },
	action_ordered: { label: 'Action ordered' },
	investigating: { label: 'Investigating' },
	charged: { label: 'Charged' },
	disputed: { label: 'Disputed' },
	resolved: { label: 'Resolved' }
};
