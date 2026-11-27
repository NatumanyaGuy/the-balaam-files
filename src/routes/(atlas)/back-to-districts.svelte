<!--
	"Back to districts". A real link to /map, but when the case file was opened from
	/map in this tab it goes back in history instead, so the list returns exactly as it
	was (open regions, search and scroll position) and the browser's Forward still works.
-->
<script lang="ts">
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import { Button } from '#lib/components/ui/button/index.js';
	import { withSample } from '#lib/atlas/links.ts';
	import { useAtlas } from './atlas-state.svelte.ts';

	let { sample }: { sample: boolean } = $props();

	const atlas = useAtlas();

	function onclick(e: MouseEvent) {
		// Modified clicks (new tab, new window) keep the normal link behaviour.
		if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		if (!atlas.canGoBack) return;
		e.preventDefault();
		history.back();
	}
</script>

<Button
	href={withSample('/map', sample)}
	variant="link"
	size="lg"
	class="-ms-3 w-fit text-base text-muted-foreground"
	{onclick}
>
	<ArrowLeftIcon aria-hidden="true" /> Back to districts
</Button>
