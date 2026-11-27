<script lang="ts">
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import InfoIcon from '@lucide/svelte/icons/info';
	import MapPinIcon from '@lucide/svelte/icons/map-pin';
	import RouteIcon from '@lucide/svelte/icons/route';
	import { Button } from '#lib/components/ui/button/index.js';
	import GhostMark from '#lib/components/ghost-mark.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<main>
	<div
		class="relative isolate flex min-h-dvh flex-col justify-between lg:flex-row lg:items-stretch"
	>
		<div
			aria-hidden="true"
			class="absolute inset-x-0 top-0 -z-10 h-[60vh] bg-linear-to-b from-background/40 via-background/80 to-background lg:hidden"
		></div>
		<div
			class="relative z-10 flex flex-col items-start justify-center px-6 pt-[45vh] pb-12 sm:px-10 lg:basis-1/2 lg:py-30"
		>
			<p class="flex items-center gap-2 text-xs tracking-[0.3em] text-primary uppercase sm:text-sm">
				<GhostMark class="size-5 text-foreground sm:size-6" />
				KIROWEEN SUBMISSION
			</p>
			<h1 class="mt-4 font-display text-4xl leading-tight font-semibold sm:text-6xl lg:text-7xl">
				The Balaam Files
			</h1>
			<p class="mt-6 max-w-xl text-base text-muted-foreground sm:text-lg">
				News stories about the Expose the Corrupt campaign, collected by district. When an action
				is announced, does anyone report what happened next? Districts with reported stories are
				marked on the map.
			</p>

			<!-- One clear first choice (the map), a second (the journey) and a quiet link (About). -->
			<nav aria-label="Start here" class="mt-10 flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
				<Button href="/map" size="lg" class="h-auto justify-start gap-3 py-3 ps-4 pe-5 text-left" data-home-link="map">
					<MapPinIcon class="size-5" aria-hidden="true" />
					<span class="flex flex-col">
						<span class="text-base font-semibold">Enter the haunted map</span>
						<span class="text-xs font-normal text-primary-foreground/75">Every district, by story</span>
					</span>
					<ArrowRightIcon
						class="ms-auto size-4 transition-transform duration-200 group-hover/button:translate-x-0.5 group-focus-visible/button:translate-x-0.5 motion-reduce:transition-none sm:ms-2"
						aria-hidden="true"
					/>
				</Button>
				<Button href="/journey" variant="outline" size="lg" class="h-auto justify-start gap-3 py-3 ps-4 pe-5 text-left" data-home-link="journey">
					<RouteIcon class="size-5" aria-hidden="true" />
					<span class="flex flex-col">
						<span class="text-base font-semibold">Follow the journey</span>
						<span class="text-xs font-normal text-muted-foreground">The campaign, stop by stop</span>
					</span>
				</Button>
				<a
					href="/about"
					data-home-link="about"
					class="inline-flex items-center gap-2 self-start rounded-md px-1 py-2 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:ms-2 sm:self-center"
				>
					<InfoIcon class="size-4" aria-hidden="true" />
					About this project
				</a>
			</nav>

			<p
				class="fixed top-10 right-5 z-20 flex items-center justify-center gap-1 text-xs text-muted-foreground"
				data-testid="health"
			>
				<span
					class=" inline-block size-1.5 items-center rounded-full align-middle"
					class:bg-rest={data.health.ok}
					class:bg-haunted={!data.health.ok}
				></span>
				Archive:
				<span class="capitalize">
					{data.health.ok ? 'open' : `unreachable (${data.health.detail})`}
				</span>
			</p>

			<a
				href="https://kiro.dev"
				target="_blank"
				rel="noopener noreferrer"
				class="mt-3 inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
			>
				Built with Kiro
			</a>
		</div>

		<img
			src="/mhb.png"
			alt="Black-and-white studio portrait of three men in profile against a dark background"
			class="absolute inset-x-0 top-0 -z-20 h-[60vh] w-full object-cover object-top lg:static lg:z-auto lg:h-dvh lg:w-[40vw] lg:object-contain"
		/>
	</div>
</main>
