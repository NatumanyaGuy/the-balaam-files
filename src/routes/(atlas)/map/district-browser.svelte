<!--
	District browser for the /map sidebar: a fuzzy search (bits-ui Command) above the
	regions as accordions. While the search has text, matches replace the accordions.
	Search text, open regions and scroll position live in the atlas state, so they're
	still there after visiting a case file.
-->
<script lang="ts">
	import { onMount, tick } from 'svelte';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import RouteIcon from '@lucide/svelte/icons/route';
	import * as Accordion from '#lib/components/ui/accordion/index.js';
	import * as Command from '#lib/components/ui/command/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { groupByRegion, withSample } from '#lib/atlas/links.ts';
	import * as Sidebar from '#lib/components/ui/sidebar/index.js';
	import type { DistrictStat, Headline } from '#lib/stories/rules.ts';
	import { useAtlas } from '../atlas-state.svelte.ts';
	import { openDistrict } from '../district-nav.ts';

	type District = { slug: string; name: string; region: string };

	let {
		districts,
		sample,
		stats,
		headline
	}: { districts: District[]; sample: boolean; stats: Record<string, DistrictStat>; headline: Headline } = $props();

	const lastUpdated = $derived(
		headline.lastUpdated
			? new Date(headline.lastUpdated.replace(' ', 'T')).toLocaleDateString('en-GB', { dateStyle: 'medium' })
			: 'not yet'
	);
	const countLabel = (slug: string) => {
		const n = stats[slug]?.count ?? 0;
		return n === 0 ? 'no stories' : `${n} ${n === 1 ? 'story' : 'stories'}`;
	};
	const regionCount = (items: District[]) => items.filter((d) => stats[d.slug]).length;

	const atlas = useAtlas();
	const groups = $derived(groupByRegion(districts));
	const searching = $derived(atlas.query.trim().length > 0);
	const sidebar = Sidebar.useSidebar();
	const href = (slug: string) => withSample(`/district/${slug}`, sample);

	// On phones the sheet only lists districts. Opening a district replaces the sheet's
	// history entry, which closes the sheet and shows the case file in the drawer.
	function select(slug: string) {
		void openDistrict(slug, sample, atlas);
	}

	function onlink(e: MouseEvent, slug: string) {
		// Desktop and modified clicks (new tab, new window) keep the normal link behaviour.
		if (!sidebar.isMobile || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
			return;
		}
		e.preventDefault();
		select(slug);
	}

	// Back on the list: put it where it was.
	onMount(() => {
		tick().then(() => atlas.scroller?.scrollTo({ top: atlas.listScroll }));
	});
</script>

<div class="flex flex-col gap-1">
	<Button href="/" variant="link"
	size="lg"
	 class="w-fit text-muted-foreground">
		<ArrowLeftIcon aria-hidden="true" /> The Balaam Files
	</Button>
	<p class="font-display text-2xl font-semibold">The haunted map</p>
	<p class="text-sm text-muted-foreground">
		News stories about the Expose the Corrupt campaign, by district. Districts with published
		stories are marked red. Cities are counted with the district that contains them.
	</p>
	<dl class="mt-3 grid grid-cols-3 gap-2 text-center" aria-label="Headline numbers">
		<div class="rounded-md border bg-background/40 px-2 py-2">
			<dt class="text-xs text-muted-foreground">Districts visited</dt>
			<dd class="font-display text-xl tabular-nums">{headline.districtsVisited}<span class="text-sm text-muted-foreground">/{headline.ofTotal}</span></dd>
		</div>
		<div class="rounded-md border bg-background/40 px-2 py-2">
			<dt class="text-xs text-muted-foreground">Stories collected</dt>
			<dd class="font-display text-xl tabular-nums">{headline.stories}</dd>
		</div>
		<div class="rounded-md border bg-background/40 px-2 py-2">
			<dt class="text-xs text-muted-foreground">Last updated</dt>
			<dd class="pt-1 text-sm">{lastUpdated}</dd>
		</div>
	</dl>
	{#if headline.stories > 0}
		<Button href={withSample('/journey', sample)} variant="outline" class="mt-3 w-full">
			<RouteIcon aria-hidden="true" /> Follow the journey, stop by stop
		</Button>
	{/if}
</div>

<!-- Command only wraps the search, so its arrow-key and Enter handling never reaches the
     accordion triggers and links below. -->
<Command.Root label="Search districts" class="contents" loop>
	<div class="sticky -top-2 z-10 -mx-2 mt-1 bg-muted px-2 pt-2 pb-2">
		<Command.Input placeholder="Search districts" bind:value={atlas.query} />
	</div>
	{#if searching}
		<Command.List class="mt-2">
			<Command.Empty>No district matches “{atlas.query.trim()}”.</Command.Empty>
			{#each groups as group (group.region)}
				<Command.Group heading={group.region}>
					{#each group.items as d (d.slug)}
						<Command.Item value={d.name} onSelect={() => select(d.slug)}>
							{d.name}
							<span class="ms-auto text-xs text-muted-foreground">{countLabel(d.slug)}</span>
						</Command.Item>
					{/each}
				</Command.Group>
			{/each}
		</Command.List>
	{/if}
</Command.Root>

{#if !searching}
	<Accordion.Root type="multiple" bind:value={atlas.openRegions} class="mt-2">
		{#each groups as group (group.region)}
			<Accordion.Item value={group.region}>
				<Accordion.Trigger class="py-3 text-base hover:no-underline cursor-pointer">
					<span class="flex flex-1 items-baseline justify-between gap-2 pe-2">
						<span>{group.region}</span>
						<span class="text-sm font-normal text-muted-foreground tabular-nums">
							{regionCount(group.items)} of {group.items.length} with stories
						</span>
					</span>
				</Accordion.Trigger>
				<Accordion.Content class="pb-2">
					<ul class="flex flex-col">
						{#each group.items as d (d.slug)}
							<li>
								<Button
									href={href(d.slug)}
									onclick={(e: MouseEvent) => onlink(e, d.slug)}
									variant="ghost"
									size="lg"
									class="w-full justify-start px-3 text-base font-normal"
								>
									{d.name}
									<span class="ms-auto text-sm text-muted-foreground tabular-nums">{countLabel(d.slug)}</span>
								</Button>
							</li>
						{/each}
					</ul>
				</Accordion.Content>
			</Accordion.Item>
		{/each}
	</Accordion.Root>
{/if}
