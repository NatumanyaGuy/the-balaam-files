import { describe, expect, it } from 'vitest';
import { planClose, planCloseDistrict, planCloseStory, planLanding, planOpen, planOpenStory } from './district-nav-plan.ts';

describe('planOpen', () => {
	it('navigates normally on desktop', () => {
		expect(planOpen({ mobile: false, onDistrictRoute: false, hasShallowDistrict: false })).toEqual({
			shallow: false,
			replace: false
		});
	});

	it('replaces when switching districts on desktop', () => {
		expect(planOpen({ mobile: false, onDistrictRoute: true, hasShallowDistrict: false })).toEqual({
			shallow: false,
			replace: true
		});
	});

	it('pushes a shallow entry from /map on a phone', () => {
		expect(planOpen({ mobile: true, onDistrictRoute: false, hasShallowDistrict: false })).toEqual({
			shallow: true,
			replace: false
		});
	});

	it('replaces the shallow entry when another district is picked', () => {
		expect(planOpen({ mobile: true, onDistrictRoute: false, hasShallowDistrict: true })).toEqual({
			shallow: true,
			replace: true
		});
	});

	it('replaces the list sheet entry when a district is picked from it', () => {
		expect(
			planOpen({ mobile: true, onDistrictRoute: false, hasShallowDistrict: false, hasShallowSheet: true })
		).toEqual({ shallow: true, replace: true });
	});

	it('ignores the sheet on desktop', () => {
		expect(
			planOpen({ mobile: false, onDistrictRoute: false, hasShallowDistrict: false, hasShallowSheet: true })
		).toEqual({ shallow: false, replace: false });
	});

	it('stays on the route when a phone landed on a district page', () => {
		expect(planOpen({ mobile: true, onDistrictRoute: true, hasShallowDistrict: false })).toEqual({
			shallow: false,
			replace: true
		});
	});
});

describe('planClose', () => {
	it('goes back from a shallow entry', () => {
		expect(planClose(true)).toBe('back');
	});

	it('goes to /map when there is no shallow entry', () => {
		expect(planClose(false)).toBe('map');
	});
});

describe('planCloseDistrict', () => {
	it('goes back one entry when only the district is open', () => {
		expect(planCloseDistrict({ hasShallowDistrict: true, hasStory: false })).toBe('back');
	});
	it('goes back two entries when a story is open on top', () => {
		expect(planCloseDistrict({ hasShallowDistrict: true, hasStory: true })).toBe('back2');
	});
	it('goes to /map when there is no shallow district entry', () => {
		expect(planCloseDistrict({ hasShallowDistrict: false, hasStory: false })).toBe('map');
		expect(planCloseDistrict({ hasShallowDistrict: false, hasStory: true })).toBe('map');
	});
});

describe('stories as shallow entries', () => {
	const district = { district: { slug: 'gulu' } };
	it('keeps the district state and adds the story', () => {
		const next = planOpenStory(district, { id: 's1' });
		expect(next).toEqual({ district: { slug: 'gulu' }, story: { id: 's1' } });
		expect(district).toEqual({ district: { slug: 'gulu' } });
	});
	it('works with no other state (desktop)', () => {
		expect(planOpenStory({}, { id: 's1' })).toEqual({ story: { id: 's1' } });
	});
	it('closing goes back only when this entry has a story', () => {
		expect(planCloseStory({ story: { id: 's1' } })).toBe('back');
		expect(planCloseStory({})).toBe('none');
	});
	it('opening then closing returns to the same state', () => {
		const before = { ...district };
		const after = planOpenStory(before, { id: 's1' });
		expect(planCloseStory(after)).toBe('back');
		const { story: _s, ...rest } = after;
		expect(rest).toEqual(before);
	});
});

describe('planLanding', () => {
	it('swaps a phone that landed on a district page for /map plus a shallow district', () => {
		expect(planLanding({ mobile: true, onDistrictRoute: true, hasShallowDistrict: false })).toBe(true);
	});
	it('does nothing on desktop, on /map, or once the shallow entry exists', () => {
		expect(planLanding({ mobile: false, onDistrictRoute: true, hasShallowDistrict: false })).toBe(false);
		expect(planLanding({ mobile: true, onDistrictRoute: false, hasShallowDistrict: false })).toBe(false);
		expect(planLanding({ mobile: true, onDistrictRoute: true, hasShallowDistrict: true })).toBe(false);
	});
});
