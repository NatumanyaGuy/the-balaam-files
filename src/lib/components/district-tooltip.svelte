<!--
	Hover tooltip for a district on the map, positioned with AnchorPop (CSS anchor positioning).
	The map is a single canvas, so the anchor is an invisible 1×1 element placed over the
	district's label point. It moves with left/top rather than transform, because Safari
	doesn't track anchors that move by transform.

	Only rendered for mouse users in browsers that support anchor positioning. Elsewhere the
	map legend still names the hovered district.
-->
<script lang="ts" module>
	import { browser } from '$app/env';

	export const tooltipSupported =
		browser &&
		typeof CSS !== 'undefined' &&
		CSS.supports('anchor-name: --a') &&
		matchMedia('(hover: hover) and (pointer: fine)').matches;
</script>

<script lang="ts">
	import { AnchorPop, AnchorPopConfig } from 'anchorpop';

	let {
		target
	}: {
		/** What to show and where, in px relative to the map container; null hides it. */
		target: { name: string; label: string; detail?: string; x: number; y: number } | null;
	} = $props();

	const config = AnchorPopConfig.tooltip_top({ id: 'district-tooltip', offset: 10 });

	let ref = $state<HTMLElement>();
	// Keep the last content while hiding so it doesn't blank out mid-transition.
	let shown = $state<{ name: string; label: string; detail: string } | null>(null);

	$effect(() => {
		if (!ref) return;
		if (target) {
			shown = { name: target.name, label: target.label, detail: target.detail ?? '' };
			if (!ref.matches(':popover-open')) ref.showPopover();
		} else if (ref.matches(':popover-open')) {
			ref.hidePopover();
		}
	});
</script>

<div
	class="pointer-events-none absolute size-px"
	style:left="{target?.x ?? 0}px"
	style:top="{target?.y ?? 0}px"
	style:anchor-name={config.from_anchor}
	aria-hidden="true"
></div>

<!-- Props are passed one by one: AnchorPopConfig's fields are $state accessors, so a spread copies nothing. -->
<AnchorPop
	bind:ref
	id={config.id}
	placement={config.placement}
	position_area={config.position_area}
	align_self={config.align_self}
	justify_self={config.justify_self}
	offset={config.offset}
	flip_axis={config.flip_axis}
	fallback_chain={config.fallback_chain}
	from_anchor={config.from_anchor}
	to_anchor={config.to_anchor}
	mode="manual"
	role="tooltip"
	aria-modal={undefined}
>
	{#if shown}
		<div class="px-3 py-2 text-sm">
			<p class="font-display font-semibold">{shown.name}</p>
			<p class="text-xs text-muted-foreground">{shown.label}</p>
			{#if shown.detail}
				<p class="text-xs text-muted-foreground">{shown.detail}</p>
			{/if}
		</div>
	{/if}
</AnchorPop>

<style>
	/* Theme AnchorPop with the app's variables. The id beats the library's class selectors. */
	:global(#district-tooltip) {
		--popover-background: var(--popover);
		--popover-border-color: var(--border);
		--popover-border-radius: var(--radius);
		--popover-shadow: 0 4px 16px oklch(0% 0 0 / 0.5);
		--popover-backdrop-filter: none;
		color: var(--popover-foreground);
	}
	/* AnchorPop 1.0.0 declared the deprecated plural form of the `position-visibility` value, which
	   makes Chrome log a deprecation on parse. patches/anchorpop@1.0.0.patch (bun patchedDependencies)
	   removes that line, so the app supplies the value here. Browsers that know the renamed
	   `anchor-visible` get it. There is no fallback to the old value name, because Chrome warns on
	   that text even inside a non-matching @supports block. Engines without `anchor-visible`
	   just don't hide the tooltip when its anchor is clipped. Remove the patch and re-add the
	   library's value once AnchorPop ships the new name. */
	@supports (position-visibility: anchor-visible) {
		:global(#district-tooltip) {
			position-visibility: anchor-visible;
		}
	}
	/* It only labels what's under the cursor, so it must never catch the pointer. */
	:global(#district-tooltip:popover-open) {
		pointer-events: none;
	}
</style>
