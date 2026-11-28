<!--
	A story tag: icon plus text label, never colour alone. Ghost tags use the Kiro ghost.
	Tags describe what a story reports. They are not accusations.
-->
<script lang="ts">
	import BanknoteIcon from '@lucide/svelte/icons/banknote';
	import GavelIcon from '@lucide/svelte/icons/gavel';
	import HandCoinsIcon from '@lucide/svelte/icons/hand-coins';
	import LockIcon from '@lucide/svelte/icons/lock';
	import MegaphoneIcon from '@lucide/svelte/icons/megaphone';
	import SearchIcon from '@lucide/svelte/icons/search';
	import UserXIcon from '@lucide/svelte/icons/user-x';
	import GhostMark from './ghost-mark.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import * as Tooltip from '#lib/components/ui/tooltip/index.ts';
	import { TAG_INFO, type StoryTag, type TagIcon } from '#lib/stories/tags.ts';

	let { tag, class: className = '' }: { tag: StoryTag; class?: string } = $props();

	const ICONS = {
		'hand-coins': HandCoinsIcon,
		banknote: BanknoteIcon,
		'user-x': UserXIcon,
		lock: LockIcon,
		search: SearchIcon,
		gavel: GavelIcon,
		megaphone: MegaphoneIcon
	} satisfies Record<Exclude<TagIcon, 'ghost'>, unknown>;

	const info = $derived(TAG_INFO[tag]);
	const Icon = $derived(info.icon === 'ghost' ? null : ICONS[info.icon]);
</script>

<!--
	The meaning shows in a tooltip on hover only. The chip is not focusable (tabindex -1), so a
	dialog that moves focus to its first focusable element never lands on it, and
	ignoreNonKeyboardFocus stops a programmatic focus from opening the tooltip. The About page and
	admin also print the meaning as text.
-->
<Tooltip.Provider delayDuration={300} ignoreNonKeyboardFocus>
	<Tooltip.Root>
		<Tooltip.Trigger>
			{#snippet child({ props })}
				<Badge {...props} tabindex={-1} variant="secondary" class={className}>
					{#if Icon}
						<Icon class="text-muted-foreground" aria-hidden="true" />
					{:else}
						<GhostMark class="size-3 text-foreground" />
					{/if}
					{info.label}
				</Badge>
			{/snippet}
		</Tooltip.Trigger>
		<Tooltip.Content>{info.meaning}</Tooltip.Content>
	</Tooltip.Root>
</Tooltip.Provider>
