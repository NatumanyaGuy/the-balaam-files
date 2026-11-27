import type { SeedRecords } from '../seed.ts';
import { busiaMeta, busiaSeed, busiaVerifiableText, busiaWire } from './busia-monitor.ts';
import { kisoroMeta, kisoroSeed, kisoroWire } from './kisoro-observer.ts';

export { busiaMeta, busiaSeed, busiaVerifiableText, busiaWire, kisoroMeta, kisoroSeed, kisoroWire };

/** Both fixtures as one seed set (two districts, two articles). */
export const allSeeds: SeedRecords = {
	districts: [...busiaSeed.districts, ...kisoroSeed.districts],
	articles: [...busiaSeed.articles, ...kisoroSeed.articles],
	visits: [...busiaSeed.visits, ...kisoroSeed.visits],
	ghosts: [...busiaSeed.ghosts, ...kisoroSeed.ghosts],
	events: [...busiaSeed.events, ...kisoroSeed.events]
};
