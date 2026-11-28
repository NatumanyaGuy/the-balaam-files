<!--
	Thin progress bar at the top of the page while a slow page navigation is pending.
	Shows only after SHOW_DELAY_MS, and only when the pathname changes (not for journey
	steps, which only change ?stop=). Shallow entries never set `navigating`.
-->
<script lang="ts">
	import { navigating } from '$app/state';
	import { reducedMotion } from '#lib/motion.svelte.ts';
	import { isPageChange, nextProgress, SHOW_DELAY_MS } from './nav-progress-logic.ts';

	const FADE_MS = 200;

	let visible = $state(false);
	let progress = $state(0);
	let finishing = $state(false);

	const pending = $derived(!!navigating.to && isPageChange(navigating.from?.url, navigating.to.url));

	let hideTimer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => {
		if (!pending) return;
		let interval: ReturnType<typeof setInterval> | undefined;
		const showTimer = setTimeout(() => {
			clearTimeout(hideTimer);
			finishing = false;
			progress = 0.1;
			visible = true;
			if (!reducedMotion.current) {
				interval = setInterval(() => (progress = nextProgress(progress)), 200);
			}
		}, SHOW_DELAY_MS);

		return () => {
			clearTimeout(showTimer);
			clearInterval(interval);
			if (visible) {
				progress = 1;
				finishing = true;
				hideTimer = setTimeout(
					() => {
						visible = false;
						finishing = false;
					},
					reducedMotion.current ? 0 : FADE_MS
				);
			}
		};
	});

	const width = $derived(reducedMotion.current ? 1 : progress);
</script>

{#if visible}
	<div
		class="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5"
		role="progressbar"
		aria-label="Loading page"
		aria-valuemin={0}
		aria-valuemax={100}
		aria-valuenow={Math.round(width * 100)}
	>
		<div
			class="bg-foreground h-full origin-left {reducedMotion.current
				? ''
				: 'transition-[width,opacity] duration-200 ease-out'} {finishing ? 'opacity-0' : 'opacity-100'}"
			style:width="{width * 100}%"
		></div>
	</div>
{/if}
