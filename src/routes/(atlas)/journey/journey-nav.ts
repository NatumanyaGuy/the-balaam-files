/**
 * Moving between journey stops. A step replaces the history entry (not shallow: the URL
 * names the stop, so it can be shared and reloaded), so Back leaves the journey instead of
 * walking back through every stop.
 */
import { goto } from '$app/navigation';
import { withSample } from '#lib/atlas/links.ts';

export const stopHref = (id: string, sample: boolean) => withSample(`/journey?stop=${encodeURIComponent(id)}`, sample);

export function goToStop(id: string, sample: boolean) {
	return goto(stopHref(id, sample), { replace: true, reset: false });
}
