import { describe, expect, it } from 'vitest';
import { groupByRegion, withSample } from './links';

describe('withSample', () => {
	it('leaves the href alone when sample mode is off', () => {
		expect(withSample('/district/gulu', false)).toBe('/district/gulu');
		expect(withSample('/map?x=1#top', false)).toBe('/map?x=1#top');
	});

	it('adds ?sample when on', () => {
		expect(withSample('/map', true)).toBe('/map?sample');
		expect(withSample('/district/gulu', true)).toBe('/district/gulu?sample');
	});

	it('keeps an existing query and hash', () => {
		expect(withSample('/map?x=1', true)).toBe('/map?x=1&sample');
		expect(withSample('/map#list', true)).toBe('/map?sample#list');
		expect(withSample('/map?x=1#list', true)).toBe('/map?x=1&sample#list');
	});

	it('does not add sample twice', () => {
		expect(withSample('/map?sample', true)).toBe('/map?sample');
	});
});

describe('groupByRegion', () => {
	const d = (name: string, region: string) => ({ slug: name.toLowerCase(), name, region });

	it('uses a fixed region order and sorts names within each region', () => {
		const groups = groupByRegion([
			d('Zombo', 'Northern'),
			d('Gulu', 'Northern'),
			d('Kampala', 'Central'),
			d('Mbale', 'Eastern'),
			d('Buikwe', 'Central'),
			d('Kasese', 'Western')
		]);
		expect(groups.map((g) => g.region)).toEqual(['Central', 'Eastern', 'Northern', 'Western']);
		expect(groups[0].items.map((i) => i.name)).toEqual(['Buikwe', 'Kampala']);
		expect(groups[2].items.map((i) => i.name)).toEqual(['Gulu', 'Zombo']);
	});

	it('drops empty regions and puts unknown regions last', () => {
		const groups = groupByRegion([d('Gulu', 'Northern'), d('Atlantis', 'Oceanic')]);
		expect(groups.map((g) => g.region)).toEqual(['Northern', 'Oceanic']);
	});
});
