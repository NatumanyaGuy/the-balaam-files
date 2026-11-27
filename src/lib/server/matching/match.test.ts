import { describe, expect, it } from 'vitest';
import { buildIndex, matchDistrict } from './match.ts';
import { jaroWinkler, normalisePlace } from './normalise.ts';

describe('normalisePlace', () => {
	it.each([
		['Gulu District', 'gulu'],
		['Gulu City', 'gulu'],
		['Kampala Capital City', 'kampala'],
		['District of Mbale', 'mbale'],
		['Kasese Municipality', 'kasese'],
		['Fort Portal City', 'fort portal'],
		['Masaka', 'masaka']
	])('%s -> %s', (input, expected) => {
		expect(normalisePlace(input)).toBe(expected);
	});
});

describe('jaroWinkler', () => {
	it('is 1 for equal strings and low for unrelated ones', () => {
		expect(jaroWinkler('ateenyi', 'ateenyi')).toBe(1);
		expect(jaroWinkler('ateenyi', 'zzzz')).toBeLessThan(0.5);
	});
	it('scores near-spellings high', () => {
		expect(jaroWinkler('atyeenyi', 'ateenyi')).toBeGreaterThan(0.9);
		expect(jaroWinkler('kyankwazi', 'kyankwanzi')).toBeGreaterThan(0.95);
	});
});

const index = buildIndex([
	{ id: 'dGulu', name: 'Gulu', region: 'Northern' },
	{ id: 'dKab', name: 'Kabarole', region: 'Western' },
	{ id: 'dWak', name: 'Wakiso', region: 'Central' },
	{ id: 'dKas', name: 'Kassanda', region: 'Central' },
	{ id: 'dKya', name: 'Kyankwanzi', region: 'Central' },
	{ id: 'dKamp', name: 'Kampala', region: 'Central' },
	{ id: 'dBus', name: 'Busia', region: 'Eastern' },
	{ id: 'dKis', name: 'Kisoro', region: 'Western' }
]);

const top = (r: { candidates: { id: string }[] }) => r.candidates[0]?.id;

describe('matchDistrict', () => {
	it('matches names with District or City suffixes', () => {
		expect(top(matchDistrict('Gulu District', index)!)).toBe('dGulu');
		expect(top(matchDistrict('Gulu City', index)!)).toBe('dGulu');
		expect(top(matchDistrict('Kampala Capital City', index)!)).toBe('dKamp');
		expect(top(matchDistrict('Busia', index)!)).toBe('dBus');
		expect(top(matchDistrict('Kisoro', index)!)).toBe('dKis');
	});
	it('knows alternative spellings', () => {
		const r = matchDistrict('Kasanda', index)!;
		expect(top(r)).toBe('dKas');
		expect(r.candidates[0].reason).toBe('alias');
	});
	it('files cities under their parent district', () => {
		const r = matchDistrict('Fort Portal City', index)!;
		expect(top(r)).toBe('dKab');
		expect(r.candidates[0].reason).toBe('city_in_district');
		expect(top(matchDistrict('Entebbe', index)!)).toBe('dWak');
	});
	it('tolerates a typo but not an unknown place', () => {
		expect(top(matchDistrict('Kyankwazi', index)!)).toBe('dKya');
		expect(matchDistrict('Atlantis', index)!.candidates).toEqual([]);
	});
	it('returns null when the article names no district', () => {
		expect(matchDistrict(null, index)).toBeNull();
	});
});
