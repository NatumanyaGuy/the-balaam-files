<script lang="ts">
	import * as Card from '#lib/components/ui/card/index.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const labels: Record<keyof typeof data.stories, string> = {
		draft: 'Drafts awaiting review',
		published: 'Published',
		retracted: 'Retracted'
	};
</script>

<svelte:head>
	<title>Dashboard · Admin · The Balaam Files</title>
</svelte:head>

<main class="mx-auto max-w-5xl px-6 py-8">
	<h1 class="font-display text-3xl font-semibold">Dashboard</h1>

	<section class="mt-6" aria-labelledby="stories-h">
		<h2 id="stories-h" class="text-muted-foreground mb-3 text-sm tracking-wide uppercase">Stories</h2>
		<div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
			{#each Object.entries(data.stories) as [state, n] (state)}
				<Card.Root class="py-4">
					<Card.Content class="px-4">
						<p class="text-3xl font-semibold">{n}</p>
						<p class="text-muted-foreground text-sm">{labels[state as keyof typeof labels]}</p>
					</Card.Content>
				</Card.Root>
			{/each}
		</div>
		<p class="mt-3 text-sm"><a href="/admin/ingest" class="text-primary underline-offset-2 hover:underline">Add or review stories</a></p>
	</section>

	<section class="mt-8" aria-labelledby="corr-h">
		<h2 id="corr-h" class="text-muted-foreground mb-3 text-sm tracking-wide uppercase">Corrections</h2>
		<p>{data.openCorrections} open</p>
	</section>
</main>
