<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import NavProgress from '#lib/components/nav-progress.svelte';
	import type { LayoutProps } from './$types';
	import Clarity from '@microsoft/clarity';
	import { onMount } from 'svelte';

	let { children }: LayoutProps = $props();

	onMount(()=>{
const projectId = "zkmm1y0hr1"
Clarity.init(projectId);
	})

</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>The Balaam Files</title>
	<meta
		name="description"
		content="A tracker of news stories about allegations and announced actions at Uganda's Ministry of Local Government, by district."
	/>
</svelte:head>

<NavProgress />

<!-- The data note appears only where story data is shown: the map legend and the case file. -->
<!-- <div class="fog" aria-hidden="true"></div> -->
<div class="relative z-10 min-h-screen">
	{@render children()}
</div>
