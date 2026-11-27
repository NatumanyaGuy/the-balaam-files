/**
 * The journey's stepping state, shared by the slideshow controls over the map, the panel
 * (heading focus, swipe on phones) and the keyboard. The layout owns one instance; the arrow
 * key handler runs in journey-controls.svelte, which is only mounted on /journey.
 */
import { getContext, setContext, tick } from 'svelte';
import { goto } from '$app/navigation';
import { withSample } from '#lib/atlas/links.ts';
import type { CaseFileStory } from '#lib/stories/case-file.ts';
import type { JourneyStop } from '#lib/stories/journey.ts';
import { targetIndex } from './journey-controls-logic.ts';
import { goToStop } from './journey-nav.ts';

export interface JourneyView {
	stops: JourneyStop<CaseFileStory>[];
	index: number;
	sample: boolean;
}

export class JourneyPlayer {
	/** The direction of the last step (1 forward, -1 back), so content slides in from that side. */
	direction = $state<1 | -1>(1);
	/**
	 * True when the journey was opened from another page of this site in this tab. Steps
	 * replace the history entry, so Back (and Exit) then returns to that page.
	 */
	canGoBack = false;
	/** The panel's stop heading, focused after a step from the keyboard or a swipe. */
	heading: HTMLElement | null = null;
	/** The controls region, for the panel's "Go to the journey controls" button. */
	controls: HTMLElement | null = null;

	#view: () => JourneyView | null;
	view = $derived.by(() => this.#view());
	total = $derived(this.view?.stops.length ?? 0);
	index = $derived(this.view?.index ?? 0);
	prev = $derived(this.view ? this.#target(-1) : null);
	next = $derived(this.view ? this.#target(1) : null);
	#moving = false;

	constructor(view: () => JourneyView | null) {
		this.#view = view;
	}

	#target(delta: number): JourneyStop<CaseFileStory> | null {
		const v = this.view!;
		const t = targetIndex(v.index, delta, v.stops.length);
		return t === null ? null : v.stops[t];
	}

	/**
	 * Move `delta` stops. `focus`: 'heading' after keys and swipes; 'keep' after a button
	 * click (focus stays on the button, or goes to the heading if the button disappeared).
	 */
	async step(delta: number, focus: 'heading' | 'keep' | 'none' = 'none') {
		const v = this.view;
		if (!v || this.#moving) return;
		const t = targetIndex(v.index, delta, v.stops.length);
		if (t === null) return;
		this.#moving = true;
		this.direction = delta > 0 ? 1 : -1;
		const from = document.activeElement as HTMLElement | null;
		try {
			await goToStop(v.stops[t].id, v.sample);
		} finally {
			this.#moving = false;
		}
		if (focus === 'none') return;
		await tick();
		if (focus === 'keep' && from?.isConnected && from !== document.body) return;
		this.heading?.focus({ preventScroll: true });
	}

	/** Leave the journey: back to the page it was opened from, or to the map for a shared link. */
	exit() {
		if (this.canGoBack) history.back();
		else void goto(withSample('/map', this.view?.sample ?? false));
	}

	focusControls() {
		const target = this.controls?.querySelector<HTMLElement>('[data-journey-next], [data-journey-prev], [data-journey-exit]');
		target?.focus();
	}
}

const KEY = Symbol('journey-player');
export const setJourneyPlayer = (p: JourneyPlayer) => setContext(KEY, p);
export const useJourneyPlayer = () => getContext<JourneyPlayer>(KEY);
