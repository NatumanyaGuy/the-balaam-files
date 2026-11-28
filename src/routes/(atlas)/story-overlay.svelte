<!--
	The full story over whatever opened it, driven by history: the open story is
	page.state.story (a shallow entry pushed by openStory), so Back closes it first.
	- dialog: desktop
	- nested: phone, stacked on the district case-file drawer
	- drawer: phone, on its own (the journey panel is not a drawer)
	Esc, tapping outside, the close button or swiping the drawer down all undo the entry.
	Focus goes back to the preview that opened it.
-->
<script lang="ts">
	import { page } from '$app/state';
	import StoryDetails from '#lib/components/story-details.svelte';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import * as Drawer from '#lib/components/ui/drawer/index.js';
	import type { CaseFileStory } from '#lib/stories/case-file.ts';
	import { closeStory, storyOpener, storyShown } from './district-nav.ts';

	let { mode }: { mode: 'dialog' | 'nested' | 'drawer' } = $props();

	const openStory = $derived<CaseFileStory | null>(page.state.story ?? null);
	// Keep the last story rendered while the dialog or drawer animates out.
	let shown = $state<CaseFileStory | null>(null);

	$effect(() => {
		if (openStory) {
			shown = openStory;
			storyShown();
		}
	});

	function onOpenChange(o: boolean) {
		if (!o) closeStory();
	}
	function restoreFocus(e: Event) {
		e.preventDefault();
		storyOpener()?.focus();
	}

	const DRAWER_CLASS = 'h-[85svh] data-[vaul-drawer-direction=bottom]:mt-0 data-[vaul-drawer-direction=bottom]:max-h-[85svh]';
</script>

{#snippet drawerBody()}
	<Drawer.Description class="sr-only">Story details</Drawer.Description>
	<div class="mt-2 min-h-0 flex-1 overflow-y-auto pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)]">
		{#if shown}
			<StoryDetails story={shown}>
				{#snippet title(text)}
					<Drawer.Title class="mt-1 font-display text-2xl leading-tight text-white">{text}</Drawer.Title>
				{/snippet}
			</StoryDetails>
		{/if}
	</div>
{/snippet}

{#if mode === 'nested'}
	<Drawer.NestedRoot open={openStory !== null} {onOpenChange}>
		<Drawer.Content class={DRAWER_CLASS} onCloseAutoFocus={restoreFocus}>
			{@render drawerBody()}
		</Drawer.Content>
	</Drawer.NestedRoot>
{:else if mode === 'drawer'}
	<Drawer.Root open={openStory !== null} {onOpenChange} shouldScaleBackground={false}>
		<Drawer.Content class={DRAWER_CLASS} onCloseAutoFocus={restoreFocus}>
			{@render drawerBody()}
		</Drawer.Content>
	</Drawer.Root>
{:else}
	<Dialog.Root open={openStory !== null} {onOpenChange}>
		<Dialog.Content
			class="max-w-xl gap-0 overflow-hidden p-0 duration-150 motion-reduce:duration-0 [&>[data-slot=dialog-close]]:z-10 [&>[data-slot=dialog-close]]:text-white"
			onCloseAutoFocus={restoreFocus}
		>
			<Dialog.Description class="sr-only">Story details</Dialog.Description>
			<div class="overflow-y-auto">
				{#if shown}
					<StoryDetails story={shown}>
						{#snippet title(text)}
							<Dialog.Title class="mt-1 font-display text-2xl leading-tight text-white">{text}</Dialog.Title>
						{/snippet}
					</StoryDetails>
				{/if}
			</div>
		</Dialog.Content>
	</Dialog.Root>
{/if}
