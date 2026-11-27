import type PocketBase from 'pocketbase';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildIndex } from '../matching/match.ts';
import { matchNames } from '../matching/service.ts';
import { ExtractionError } from './llm-extract.ts';
import type { ChatResult } from './groq.ts';
import { extractStory, storyJsonSchema } from './extract-story.ts';
import { STORY_SYSTEM_PROMPT } from './story-prompt.ts';
import { copiedRun, validateStory } from './validate-story.ts';
import { textCache } from './text-cache.ts';

vi.mock('./fetch.ts', async (orig) => ({ ...(await orig<typeof import('./fetch.ts')>()), fetchPage: vi.fn() }));
const { fetchPage, FetchError } = await import('./fetch.ts');
const { pbDay, runStoryExtraction, submitStoryPaste, submitStoryUrl } = await import('./story-service.ts');

// A made-up article. No real person or event.
const ARTICLE = `The minister visited Examplelands District on Monday and said the district payroll would be audited after residents raised concerns about names on the teachers payroll.
The Chief Administrative Officer was interdicted pending an investigation, the Ministry of Local Government said in a statement.
Residents told the district council that some names belong to people who do not exist and asked auditors to verify the list before salaries are paid next month.`;
const LONG_ARTICLE = Array(8).fill(ARTICLE).join('\n');

const GOOD = {
	title: 'CAO interdicted over payroll',
	outlet: 'Test Daily',
	published_at: '2026-06-03',
	action_date: '2026-06-01',
	summary: 'A district officer was interdicted while the payroll is examined. Residents alleged that some names on the list were not real.',
	districts: ['Examplelands'],
	is_roundup: false,
	mentioned_districts: [] as string[],
	tags: ['interdiction', 'ghost_workers', 'investigation'],
	source_type: 'independent_news'
};
const reply = (obj: unknown): ChatResult => ({ content: typeof obj === 'string' ? obj : JSON.stringify(obj), model: 'test-model', usage: null });
const META = { title: 'CAO interdicted', outlet: 'Test Daily', publishedAt: '2026-06-03T07:00:00.000Z' };

/* ------------------------- a small fake PocketBase ------------------------- */

type Row = Record<string, unknown> & { id: string };
function fakePb(seed: Row[] = []) {
	const stories: Row[] = [...seed];
	const districts: Row[] = [
		{ id: 'd_example', name: 'Examplelands', region: 'Central' },
		{ id: 'd_busia', name: 'Busia', region: 'Eastern' }
	];
	const pb = {
		stories,
		filter: (expr: string, params: Record<string, string>) => JSON.stringify({ expr, params }),
		collection: (name: string) => {
			const rows = name === 'stories' ? stories : districts;
			return {
				getFirstListItem: async (f: string) => {
					const { params } = JSON.parse(f);
					const r = rows.find((x) => x.url === params.u);
					if (!r) throw new Error('404');
					return r;
				},
				getOne: async (id: string) => {
					const r = rows.find((x) => x.id === id);
					if (!r) throw new Error('404');
					return r;
				},
				getFullList: async () => rows,
				create: async (body: Record<string, unknown>) => {
					const r = { id: `s${rows.length + 1}`, ...body };
					rows.push(r);
					return r;
				},
				update: async (id: string, body: Record<string, unknown>) => {
					const r = rows.find((x) => x.id === id)!;
					Object.assign(r, body);
					return r;
				}
			};
		}
	};
	return pb as typeof pb & PocketBase;
}

const html = (text: string) =>
	`<html><head><title>CAO interdicted</title><meta property="og:image" content="/media/cao.jpg"><meta property="og:site_name" content="Test Daily"><meta property="article:published_time" content="2026-06-03T07:00:00Z"></head><body><article><h1>CAO interdicted</h1>${text
		.split('\n')
		.map((p) => `<p>${p}</p>`)
		.join('')}</article></body></html>`;

beforeEach(() => vi.mocked(fetchPage).mockReset());
afterEach(() => vi.restoreAllMocks());

describe('story extraction schema and prompt', () => {
	it('asks for exactly the ten fields, strictly', () => {
		const schema = storyJsonSchema() as { properties: Record<string, unknown>; additionalProperties: boolean; required: string[] };
		expect(Object.keys(schema.properties).sort()).toEqual([
			'action_date',
			'districts',
			'is_roundup',
			'mentioned_districts',
			'outlet',
			'published_at',
			'source_type',
			'summary',
			'tags',
			'title'
		]);
		expect(schema.additionalProperties).toBe(false);
		expect(schema.required.sort()).toEqual(Object.keys(schema.properties).sort());
	});
	it('treats the article as data and lists every tag', () => {
		expect(STORY_SYSTEM_PROMPT).toMatch(/untrusted DATA/);
		for (const t of ['ghost_workers', 'pushback', 'court']) expect(STORY_SYSTEM_PROMPT).toContain(`"${t}"`);
		expect(STORY_SYSTEM_PROMPT).toMatch(/Never name an accused individual/);
		expect(STORY_SYSTEM_PROMPT).toMatch(/"action_date": the date the visit or the announced action happened/);
		expect(STORY_SYSTEM_PROMPT).toMatch(/Never copy the publication date by default/);
	});
});

describe('extractStory', () => {
	it('returns a valid proposal', async () => {
		const out = await extractStory({ text: ARTICLE, meta: META, chat: async () => reply(GOOD) });
		expect(out.data.tags).toEqual(GOOD.tags);
		expect(out.attempts).toBe(1);
		expect(out.warnings.filter((w) => w.severity === 'error')).toEqual([]);
	});

	it('retries once after invalid JSON, then succeeds', async () => {
		const chat = vi.fn().mockResolvedValueOnce(reply('not json')).mockResolvedValueOnce(reply(GOOD));
		const out = await extractStory({ text: ARTICLE, meta: META, chat });
		expect(out.attempts).toBe(2);
		expect(chat.mock.calls[1][0].at(-1).content).toMatch(/not valid JSON/);
	});

	it('gives up after two bad answers', async () => {
		await expect(extractStory({ text: ARTICLE, meta: META, chat: async () => reply({ ...GOOD, tags: ['guilty'] }) })).rejects.toBeInstanceOf(ExtractionError);
	});

	it('flags guilt wording as an error and strong wording as a warning', async () => {
		const out = await extractStory({ text: ARTICLE, meta: META, chat: async () => reply({ ...GOOD, summary: 'The officer is a thief. Funds were stolen.' }) });
		expect(out.warnings.find((w) => w.code === 'wording')?.severity).toBe('error');
		expect(out.warnings.some((w) => w.code === 'wording_strong')).toBe(true);
	});

	it('flags a summary that copies the article', async () => {
		const summary = 'Residents told the district council that some names belong to people who do not exist. That is all.';
		const out = await extractStory({ text: ARTICLE, meta: META, chat: async () => reply({ ...GOOD, summary }) });
		expect(out.warnings.some((w) => w.code === 'copied_text')).toBe(true);
	});
});

describe('validateStory', () => {
	it('clears a bad date, dedupes tags, falls back to the page outlet, and never invents data', () => {
		const { data, warnings } = validateStory({ ...GOOD, published_at: '2026-02-30', tags: ['court', 'court'], outlet: '' } as never, ARTICLE, { outlet: 'Page Outlet' });
		expect(data.published_at).toBeNull();
		expect(data.tags).toEqual(['court']);
		expect(data.outlet).toBe('Page Outlet');
		expect(warnings.map((w) => w.code)).toEqual(expect.arrayContaining(['bad_date', 'duplicate_tag', 'outlet_from_page']));
		expect(data.districts).toEqual(GOOD.districts);
	});
	it('clears an invalid action date and warns when it is after publication', () => {
		const bad = validateStory({ ...GOOD, action_date: '2026-13-01' } as never, ARTICLE, { outlet: '' });
		expect(bad.data.action_date).toBeNull();
		expect(bad.warnings.some((w) => w.code === 'bad_date' && w.field === 'action_date')).toBe(true);
		const late = validateStory({ ...GOOD, action_date: '2026-06-10' } as never, ARTICLE, { outlet: '' });
		expect(late.data.action_date).toBe('2026-06-10');
		expect(late.warnings.map((w) => w.code)).toContain('action_after_publication');
		const ok = validateStory({ ...GOOD, action_date: null } as never, ARTICLE, { outlet: '' });
		expect(ok.warnings.some((w) => w.field === 'action_date')).toBe(false);
	});

	it('warns when there are no tags or districts, or too many sentences', () => {
		const { warnings } = validateStory({ ...GOOD, tags: [], districts: [], summary: 'One. Two. Three. Four.' } as never, ARTICLE, { outlet: '' });
		expect(warnings.map((w) => w.code)).toEqual(expect.arrayContaining(['no_tags', 'no_districts', 'summary_sentences']));
	});
	it('detects copied runs of 8 words, ignoring case and punctuation', () => {
		expect(copiedRun('THE minister visited Examplelands District, on Monday and said', ARTICLE)).not.toBeNull();
		expect(copiedRun('A minister went to a district and announced an audit of pay.', ARTICLE)).toBeNull();
	});
});

describe('main district rule in validateStory', () => {
	// A made-up version of a campaign story: one baraza, other districts named in passing.
	const campaign = {
		...GOOD,
		title: 'Minister interdicts 42 officials in Kanungu',
		districts: ['Kanungu'],
		mentioned_districts: ['Kabale', 'Rukiga', 'Kisoro', 'Rukungiri']
	};
	const run = (o: object) => validateStory({ ...campaign, ...o } as never, ARTICLE, { outlet: '' });

	it('keeps the main district and the named ones apart', () => {
		const { data, warnings } = run({});
		expect(data.districts).toEqual(['Kanungu']);
		expect(data.mentioned_districts).toEqual(['Kabale', 'Rukiga', 'Kisoro', 'Rukungiri']);
		expect(warnings.map((w) => w.code)).not.toContain('title_district_mismatch');
	});

	it('moves extra districts out of the counted list when it is not a roundup', () => {
		const { data, warnings } = run({ districts: ['Kanungu', 'Kabale', 'Rukiga'], mentioned_districts: ['Kabale', 'Kisoro'] });
		expect(data.districts).toEqual(['Kanungu']);
		expect(data.mentioned_districts).toEqual(['Kabale', 'Kisoro', 'Rukiga']);
		expect(warnings.map((w) => w.code)).toContain('many_districts_not_roundup');
	});

	it('keeps every district of a real roundup and never counts a name twice', () => {
		const { data, warnings } = run({ is_roundup: true, districts: ['Kanungu', 'Kabale', 'kabale District'], mentioned_districts: ['Kabale', 'Kisoro'] });
		expect(data.is_roundup).toBe(true);
		expect(data.districts).toEqual(['Kanungu', 'Kabale']);
		expect(data.mentioned_districts).toEqual(['Kisoro']);
		expect(warnings.map((w) => w.code)).not.toContain('many_districts_not_roundup');
	});

	it('a roundup with fewer than two districts is not a roundup', () => {
		const { data, warnings } = run({ is_roundup: true });
		expect(data.is_roundup).toBe(false);
		expect(warnings.map((w) => w.code)).toContain('roundup_with_one_district');
	});

	it('warns, but does not change anything, when the headline names another district', () => {
		const { data, warnings } = run({ title: 'Kabale officials interdicted' });
		expect(data.districts).toEqual(['Kanungu']);
		expect(warnings.find((w) => w.code === 'title_district_mismatch')?.message).toMatch(/Kabale/);
	});

	it('does not warn when the headline names the main district as well', () => {
		expect(run({ title: 'Kanungu and Kabale: officials interdicted' }).warnings.map((w) => w.code)).not.toContain('title_district_mismatch');
	});
});

describe('the prompt defines the main district', () => {
	it('says what counts as main, a roundup, and a mention', () => {
		expect(STORY_SYSTEM_PROMPT).toMatch(/exactly ONE name, the main district/);
		expect(STORY_SYSTEM_PROMPT).toMatch(/"is_roundup": true ONLY when/);
		expect(STORY_SYSTEM_PROMPT).toMatch(/"mentioned_districts"/);
		expect(STORY_SYSTEM_PROMPT).toMatch(/Never add a district just because the headline names it/);
	});
});

describe('district names', () => {
	const index = buildIndex([
		{ id: 'k', name: 'Kabarole', region: 'Western' },
		{ id: 'b', name: 'Busia', region: 'Eastern' },
		{ id: 's', name: 'Sembabule', region: 'Central' }
	]);
	it('pre-selects exact and likely matches, suggests nothing for those, reports unknown names', () => {
		const m = matchNames(['Busia', 'Fort Portal', 'Ssembabule', 'Atlantis', 'busia'], index);
		expect(m.selected.map((s) => s.id).sort()).toEqual(['b', 'k', 's']);
		expect(m.unmatched).toEqual(['Atlantis']);
	});
});

describe('story ingest service', () => {
	it('fetches a link and creates a draft; the text stays in memory only', async () => {
		vi.mocked(fetchPage).mockResolvedValue({ html: html(LONG_ARTICLE), finalUrl: 'https://test.example.org/news/cao', status: 200 } as never);
		const pb = fakePb();
		const r = await submitStoryUrl(pb, 'https://test.example.org/news/cao/?utm_source=x');
		expect(r.ok).toBe(true);
		const row = pb.stories[0];
		expect(row.url).toBe('https://test.example.org/news/cao');
		expect(row.state).toBe('draft');
		expect(row.published_at).toBe('2026-06-03 00:00:00.000Z');
		expect(row.image_url).toBe('https://test.example.org/media/cao.jpg');
		expect(JSON.stringify(row)).not.toContain('payroll would be audited');
		expect(textCache.get(row.id)).toContain('payroll would be audited');
	});

	it('blocks an identical canonical URL and names the existing story', async () => {
		const pb = fakePb([{ id: 'old', url: 'https://test.example.org/news/cao', title: 'Earlier', state: 'published' }]);
		const r = await submitStoryUrl(pb, 'https://TEST.example.org/news/cao#top');
		expect(r).toMatchObject({ ok: false, existing: { id: 'old', state: 'published' } });
		expect(!r.ok && r.message).toMatch(/Earlier.*published/);
		expect(fetchPage).not.toHaveBeenCalled();
		expect(pb.stories.length).toBe(1);
	});

	it('a different link from another outlet about the same visit is a new story', async () => {
		vi.mocked(fetchPage).mockResolvedValue({ html: html(LONG_ARTICLE), finalUrl: 'https://other.example.org/x', status: 200 } as never);
		const pb = fakePb([{ id: 'old', url: 'https://test.example.org/news/cao', title: 'Earlier', state: 'published' }]);
		expect((await submitStoryUrl(pb, 'https://other.example.org/x')).ok).toBe(true);
		expect(pb.stories.length).toBe(2);
	});

	it('falls back to paste when the page is paywalled or too short, creating nothing', async () => {
		const pb = fakePb();
		vi.mocked(fetchPage).mockRejectedValueOnce(new FetchError('http_error', 'HTTP 402', 402));
		const paywalled = await submitStoryUrl(pb, 'https://test.example.org/paywall');
		expect(paywalled).toMatchObject({ ok: false, needsPaste: true, url: 'https://test.example.org/paywall' });
		vi.mocked(fetchPage).mockResolvedValueOnce({ html: html('Too short.'), finalUrl: 'https://test.example.org/short', status: 200 } as never);
		expect(await submitStoryUrl(pb, 'https://test.example.org/short')).toMatchObject({ ok: false, needsPaste: true });
		expect(pb.stories.length).toBe(0);

		const pasted = await submitStoryPaste(pb, { url: 'https://test.example.org/paywall', text: ARTICLE, title: 'Pasted' });
		expect(pasted.ok).toBe(true);
		expect(pb.stories[0]).toMatchObject({ url: 'https://test.example.org/paywall', title: 'Pasted', state: 'draft' });
	});

	it('keeps one main district and moves the other named districts to "Also named"', async () => {
		vi.mocked(fetchPage).mockResolvedValue({ html: html(LONG_ARTICLE), finalUrl: 'https://test.example.org/news/cao', status: 200 } as never);
		const pb = fakePb();
		const sub = await submitStoryUrl(pb, 'https://test.example.org/news/cao');
		if (!sub.ok) throw new Error(sub.message);
		// A model that still lists every district it saw: Examplelands is the first and main one.
		const run = await runStoryExtraction(pb, sub.storyId, { apiKey: 'k', model: 'm' }, async () =>
			reply({ ...GOOD, districts: ['Examplelands', 'Busia'], mentioned_districts: ['Nowhere'] })
		);
		expect(run.ok && run.warnings.map((w) => w.code)).toContain('many_districts_not_roundup');
		expect(pb.stories[0]).toMatchObject({ districts: ['d_example'], is_roundup: false, mentioned_districts: ['d_busia'] });
	});

	it('a roundup counts in each covered district', async () => {
		vi.mocked(fetchPage).mockResolvedValue({ html: html(LONG_ARTICLE), finalUrl: 'https://test.example.org/news/cao', status: 200 } as never);
		const pb = fakePb();
		const sub = await submitStoryUrl(pb, 'https://test.example.org/news/cao');
		if (!sub.ok) throw new Error(sub.message);
		await runStoryExtraction(pb, sub.storyId, { apiKey: 'k', model: 'm' }, async () =>
			reply({ ...GOOD, districts: ['Examplelands', 'Busia'], is_roundup: true })
		);
		expect(pb.stories[0]).toMatchObject({ districts: ['d_example', 'd_busia'], is_roundup: true, mentioned_districts: [] });
	});

	it('extract writes the proposal into the draft with pre-selected districts', async () => {
		vi.mocked(fetchPage).mockResolvedValue({ html: html(LONG_ARTICLE), finalUrl: 'https://test.example.org/news/cao', status: 200 } as never);
		const pb = fakePb();
		const sub = await submitStoryUrl(pb, 'https://test.example.org/news/cao');
		if (!sub.ok) throw new Error(sub.message);
		const run = await runStoryExtraction(pb, sub.storyId, { apiKey: 'k', model: 'm' }, async () =>
			reply({ ...GOOD, districts: ['Examplelands'], mentioned_districts: ['Busia'] })
		);
		expect(run.ok).toBe(true);
		expect(run.ok && run.matches.unmatched).toEqual([]);
		expect(pb.stories[0]).toMatchObject({ summary: GOOD.summary, districts: ['d_example'], tags: GOOD.tags, state: 'draft', action_date: '2026-06-01 00:00:00.000Z' });
	});

	it('refuses to extract once the text has expired', async () => {
		const pb = fakePb([{ id: 'gone', url: 'https://x.example.org/a', title: 'T', state: 'draft' }]);
		expect(await runStoryExtraction(pb, 'gone', { apiKey: 'k', model: 'm' }, async () => reply(GOOD))).toMatchObject({ ok: false });
	});

	it('stores days for PocketBase in Kampala time', () => {
		expect(pbDay('2026-06-03')).toBe('2026-06-03 00:00:00.000Z');
		expect(pbDay('2026-06-03T22:30:00Z')).toBe('2026-06-04 00:00:00.000Z');
		expect(pbDay(null)).toBe('');
	});
});
