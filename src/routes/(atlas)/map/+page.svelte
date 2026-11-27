<script lang="ts">
	import DistrictBrowser from './district-browser.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>The haunted map · The Balaam Files</title>
</svelte:head>

<DistrictBrowser districts={data.districts} sample={data.sample} stats={data.stats} headline={data.headline} />
