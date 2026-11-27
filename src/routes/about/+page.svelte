<script lang="ts">
	import { onMount } from 'svelte';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import FileTextIcon from '@lucide/svelte/icons/file-text';
	import CalendarIcon from '@lucide/svelte/icons/calendar';
	import MapPinIcon from '@lucide/svelte/icons/map-pin';
	import CircleOffIcon from '@lucide/svelte/icons/circle-off';
	import RouteIcon from '@lucide/svelte/icons/route';
	import { JOURNEY_WINDOW_DAYS } from '#lib/stories/journey.ts';
	import GhostMark from '#lib/components/ghost-mark.svelte';
	import TagChip from '#lib/components/tag-chip.svelte';
	import { NO_STORIES_LABEL, VISITED_LABEL } from '#lib/stories/rules.ts';
	import { TAGS, TAG_INFO } from '#lib/stories/tags.ts';

	let heading: HTMLHeadingElement | undefined = $state();

	onMount(() => heading?.focus());
</script>

<svelte:head>
	<title>About · The Balaam Files</title>
	<meta
		name="description"
		content="What The Balaam Files is, where the stories come from, and how to read tags, the map and the dates."
	/>
</svelte:head>

<div class="mx-auto flex max-w-3xl flex-col px-5 pb-10 sm:px-8">
	<nav class="flex items-center justify-between py-6" aria-label="Page">
		<a
			href="/"
			class="inline-flex items-center gap-2 rounded-md py-2 pr-3 text-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
		>
			<ArrowLeftIcon class="size-4" aria-hidden="true" />
			Back
		</a>
		<a
			href="/map"
			class="rounded-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
		>
			Haunted map
		</a>
	</nav>

	<main class="space-y-6">
		<header class="pt-4 pb-4">
			<p class="flex items-center gap-2 text-xs tracking-[0.3em] text-muted-foreground uppercase">
				<GhostMark class="size-5 text-foreground" />
				About this project
			</p>
			<h1
				bind:this={heading}
				tabindex="-1"
				class="mt-4 font-display text-4xl leading-tight font-semibold text-balance outline-none sm:text-5xl"
			>
				What this is, and how to read it
			</h1>
		</header>

		<section class="space-y-5 rounded-lg border border-border bg-card p-5 sm:p-6">
			<p class="text-base leading-relaxed text-muted-foreground">
				The Balaam Files collects news stories about Minister Balaam Barugahara's Expose the Corrupt
				visits to Ugandan districts, and about what was reported afterwards. Each record is one news
				story, linked to the districts it covers and tagged by what it reports. It is modelled on
				Transparency International's Health Atlas.
			</p>
			<p class="text-base leading-relaxed text-muted-foreground">
				The question is simple: after an announcement, does anyone report what happened next? Every
				story describes allegations or announcements reported by an outlet. None of it is a finding
				of fact.
			</p>
		</section>

		<section class="rounded-lg border border-border bg-card p-5 sm:p-6">
			<h2 class="flex items-center gap-3 font-display text-2xl font-semibold">
				<FileTextIcon class="size-5 text-muted-foreground" aria-hidden="true" />
				Where the information comes from
			</h2>
			<ul class="mt-4 list-disc space-y-3 pl-5 text-base leading-relaxed text-muted-foreground">
				<li>Only published news stories. Each card links to the outlet's own report.</li>
				<li>
					The summaries are written in our own words, two or three sentences each. Article text is
					never copied or stored. An AI drafts a proposal and a person checks and approves every story.
				</li>
				<li>
					Stories are not merged. When two outlets cover the same visit, both stories appear. The
					same link is never added twice.
				</li>
				<li>Accused people are never named in our summaries. They are described by role.</li>
			</ul>
		</section>

		<section class="rounded-lg border border-border bg-card p-5 sm:p-6">
			<h2 class="font-display text-2xl font-semibold">Tags</h2>
			<p class="mt-4 text-base leading-relaxed text-muted-foreground">
				A tag says what a story reports. A tag is not an accusation, and it does not mean the claim
				is true.
			</p>
			<dl class="mt-5 grid gap-3 text-base leading-relaxed sm:grid-cols-2">
				{#each TAGS as t (t)}
					<div class="rounded-md bg-background/60 p-4">
						<dt><TagChip tag={t} /></dt>
						<dd class="mt-2 text-sm text-muted-foreground">{TAG_INFO[t].meaning}</dd>
					</div>
				{/each}
			</dl>
		</section>

		<section class="rounded-lg border border-border bg-card p-5 sm:p-6">
			<h2 class="font-display text-2xl font-semibold">Reading the map</h2>
			<ul class="mt-4 space-y-2 text-base">
				<li class="flex items-center gap-3">
					<span class="inline-block size-4 rounded-sm border border-border" style:background="var(--haunt-visited)"></span>
					<span><strong class="font-medium text-foreground">{VISITED_LABEL}</strong>: at least one published story covers the district.</span>
				</li>
				<li class="flex items-center gap-3">
					<span class="inline-block size-4 rounded-sm border border-border" style:background="var(--haunt-none)"></span>
					<span><strong class="font-medium text-foreground">{NO_STORIES_LABEL}</strong>: this archive has no published story about it.</span>
				</li>
			</ul>
			<p class="mt-4 text-base leading-relaxed text-muted-foreground">
				Each story counts in one main district, the place where the visit or action it reports took
				place. Other districts the article only names are listed on the story as "Also named" and do
				not count. A roundup, which reports something specific in each of several districts, is
				marked "Covers several districts" and counts once in each of them. "No stories yet" does not
				mean nothing happened there, only that no story has been collected.
			</p>
			<ul class="mt-4 space-y-4 text-base leading-relaxed text-muted-foreground">
				<li class="flex gap-3">
					<MapPinIcon class="mt-1 size-4 shrink-0" aria-hidden="true" />
					<p>
						<strong class="font-medium text-foreground">Cities count with their district.</strong>
						The map has 136 areas: 135 districts and Kampala.
					</p>
				</li>
				<li class="flex gap-3">
					<GhostMark class="mt-1 size-4 shrink-0 text-haunted" />
					<p>
						<strong class="font-medium text-foreground">Red only marks districts with stories.</strong>
						Both states also have a text label, so the map never relies on colour alone. Everything on
						the map is also in the district list.
					</p>
				</li>
			</ul>
		</section>

		<section class="rounded-lg border border-border bg-card p-5 sm:p-6">
			<h2 class="flex items-center gap-3 font-display text-2xl font-semibold">
				<CalendarIcon class="size-5 text-muted-foreground" aria-hidden="true" />
				Dates
			</h2>
			<ul class="mt-4 list-disc space-y-3 pl-5 text-base leading-relaxed text-muted-foreground">
				<li>
					<strong class="font-medium text-foreground">Action date</strong>: when the visit or the
					announced action happened, as the story reports it. Many stories don't say, so it is often
					empty.
				</li>
				<li>
					<strong class="font-medium text-foreground">Publication date</strong>: when the outlet
					published the story.
				</li>
				<li>Stories are ordered by the action date, or by the publication date when there is none.</li>
			</ul>
			<p class="mt-4 text-base leading-relaxed text-muted-foreground">
				Images come from the outlet's own page and are shown from the outlet's site. They are never
				copied here.
			</p>
		</section>

		<section class="rounded-lg border border-border bg-card p-5 sm:p-6">
			<h2 class="flex items-center gap-3 font-display text-2xl font-semibold">
				<RouteIcon class="size-5 text-muted-foreground" aria-hidden="true" />
				The journey
			</h2>
			<p class="mt-4 text-base leading-relaxed text-muted-foreground">
				<a href="/journey" class="text-foreground underline underline-offset-2">The journey</a> follows
				the campaign stop by stop, in the order the stories report it. Step through with the edges of
				the map or the arrow keys; Exit at the top left leaves it. On a phone you can also swipe the
				top of the stop panel left or right.
			</p>
			<ul class="mt-4 list-disc space-y-3 pl-5 text-base leading-relaxed text-muted-foreground">
				<li>
					<strong class="font-medium text-foreground">A stop</strong> is one district on one visit.
					Stories about the same district up to {JOURNEY_WINDOW_DAYS} days apart are one stop, so two
					outlets covering the same visit appear together. A later visit to that district is a new stop.
					A roundup is one stop with all its districts.
				</li>
				<li>
					Each story sits at its action date. When a stop's stories give none, it uses the
					publication date and says "date from publication", which may be a few days after the visit.
				</li>
				<li>Stories with no date at all are left out of the journey, and the journey says how many.</li>
				<li>
					On the map, the current stop is outlined, earlier stops stay red and districts not reached yet
					are grey. Each state has a text label in the legend.
				</li>
			</ul>
		</section>

		<section class="rounded-lg border border-border bg-card p-5 sm:p-6">
			<h2 class="flex items-center gap-3 font-display text-2xl font-semibold">
				<CircleOffIcon class="size-5 text-muted-foreground" aria-hidden="true" />
				What this cannot tell you
			</h2>
			<ul class="mt-4 list-disc space-y-3 pl-5 text-base leading-relaxed text-muted-foreground">
				<li>Whether any allegation is true. That is for the courts and the authorities.</li>
				<li>Whether an outlet got it right. A story may be corrected or retracted.</li>
				<li>
					How much corruption there is in a district. Story counts measure coverage, not corruption.
				</li>
				<li>What happened that no outlet reported.</li>
			</ul>
			<p class="mt-5 text-base leading-relaxed text-muted-foreground">
				If a story is retracted, it is hidden from the map and the district counts are worked out again.
			</p>
		</section>
	</main>
</div>
