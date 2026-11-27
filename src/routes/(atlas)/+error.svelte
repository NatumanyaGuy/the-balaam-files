<!-- Errors inside the atlas (for example an unknown district) render in the sidebar,
     so the map stays on screen. -->
<script lang="ts">
	import { page } from '$app/state';
	import BackToDistricts from './back-to-districts.svelte';
</script>

<svelte:head>
	<title
		>{page.status === 404 ? 'No such district' : 'Something went wrong'} · The Balaam Files</title
	>
</svelte:head>

<section class="flex flex-col gap-3 px-2">
	<BackToDistricts sample={!!page.data.sample} />
	<h2 class="font-display text-3xl font-semibold">
		{page.status === 404 ? 'No such district' : 'Something went wrong'}
	</h2>
	<p class="text-muted-foreground">
		{page.status === 404
			? 'That address doesn’t match any of the 136 districts. Pick one from the list or the map.'
			: (page.error?.message ?? 'Please try again.')}
	</p>
</section>
