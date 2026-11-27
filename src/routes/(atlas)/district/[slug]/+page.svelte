<script lang="ts">
	import { tick } from 'svelte';
	import BackToDistricts from '../../back-to-districts.svelte';
	import { useAtlas } from '../../atlas-state.svelte.ts';
	import CaseFile from './case-file.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const atlas = useAtlas();
	let heading = $state<HTMLElement | null>(null);

	// Each time a case file opens (including switching districts): start at the top and
	// move focus to its heading so screen readers announce it.
	$effect(() => {
		void data.district.slug;
		tick().then(() => {
			atlas.scroller?.scrollTo({ top: 0 });
			heading?.focus({ preventScroll: true });
		});
	});
</script>

<svelte:head>
	<title>{data.district.name} · The haunted map · The Balaam Files</title>
</svelte:head>

<section class="flex flex-col gap-4 px-2" aria-live="polite">
	<BackToDistricts sample={data.sample} />
	<div>
		<CaseFile {data}>
			{#snippet title(name)}
				<h2
					bind:this={heading}
					tabindex="-1"
					class="mt-2 font-display text-4xl font-semibold outline-none"
				>
					{name}
				</h2>
			{/snippet}
		</CaseFile>
	</div>
</section>
