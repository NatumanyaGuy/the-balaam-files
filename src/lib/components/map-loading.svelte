<!--
	Shown over the map until MapLibre has mounted: the Kiro mark, pulsing. Fills its parent,
	which must be positioned. The pulse stops under prefers-reduced-motion (layout.css shortens
	every animation). The image is decorative; the status text is for screen readers.
-->
<div
	role="status"
	data-testid="map-loading"
	class="flex h-full w-full items-center justify-center bg-background"
>
	<img src="/kiro-color.svg" alt="" width="64" height="64" class="size-16 animate-pulse" />
	<span class="sr-only">Loading map</span>
</div>
