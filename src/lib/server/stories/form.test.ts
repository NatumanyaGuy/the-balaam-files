import { describe, expect, it } from 'vitest';
import { readStoryForm, toRecord } from './form.ts';

function form(extra: Record<string, string> = {}) {
	const f = new FormData();
	const base: Record<string, string> = {
		title: 'Story',
		outlet: 'Outlet',
		published_at: '2026-06-05',
		summary: 'Officials were reportedly interdicted. A review was announced.',
		source_type: 'independent_news',
		original_url: '',
		image_url: '',
		action_date: '',
		...extra
	};
	for (const [k, v] of Object.entries(base)) f.set(k, v);
	f.append('districts', 'd1');
	f.append('tags', 'interdiction');
	return f;
}

describe('review form: image and action date', () => {
	it('accepts both empty', () => {
		const r = readStoryForm(form());
		expect(r.success).toBe(true);
		if (r.success) expect(toRecord(r.output)).toMatchObject({ image_url: '', action_date: '' });
	});
	it('accepts an http(s) image and an ISO action date, stored as a PocketBase day', () => {
		const r = readStoryForm(form({ image_url: ' https://cdn.example.org/a.jpg ', action_date: '2026-06-03' }));
		expect(r.success).toBe(true);
		if (r.success) expect(toRecord(r.output)).toMatchObject({ image_url: 'https://cdn.example.org/a.jpg', action_date: '2026-06-03 00:00:00.000Z' });
	});
	it('rejects other schemes, non-URLs, over-long links and bad dates', () => {
		for (const image_url of ['javascript:alert(1)', 'data:image/png;base64,AA', 'not a url', `https://x.org/${'a'.repeat(2000)}`]) {
			expect(readStoryForm(form({ image_url })).success, image_url).toBe(false);
		}
		for (const action_date of ['2026-13-01', '3 June', '2026/06/03']) {
			expect(readStoryForm(form({ action_date })).success, action_date).toBe(false);
		}
	});
});
