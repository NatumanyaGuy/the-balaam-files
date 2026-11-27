<!--
	A stage as icon plus text label. The icon is decoration; the label carries the meaning.
	Stage icons are grey. Red is reserved for haunting.
-->
<script lang="ts">
	import type { Component } from 'svelte';
	import CheckIcon from '@lucide/svelte/icons/check';
	import GavelIcon from '@lucide/svelte/icons/gavel';
	import MegaphoneIcon from '@lucide/svelte/icons/megaphone';
	import MessageSquareAlertIcon from '@lucide/svelte/icons/message-square-alert';
	import ScaleIcon from '@lucide/svelte/icons/scale';
	import SearchIcon from '@lucide/svelte/icons/search';
	import type { Stage } from '#lib/ontology/enums.ts';
	import { STAGE_DISPLAY } from '#lib/ontology/stage-display.ts';
	import { cn } from '#lib/utils.js';

	let { stage, class: className }: { stage: Stage; class?: string } = $props();

	const ICONS: Record<Stage, Component> = {
		reported: MegaphoneIcon,
		action_ordered: GavelIcon,
		investigating: SearchIcon,
		charged: ScaleIcon,
		disputed: MessageSquareAlertIcon,
		resolved: CheckIcon
	};

	const Icon = $derived(ICONS[stage]);
</script>

<span class={cn('inline-flex items-center gap-2 font-medium text-foreground', className)}>
	<span
		class="inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-secondary text-stirring"
	>
		<Icon class="size-4" aria-hidden="true" />
	</span>
	{STAGE_DISPLAY[stage].label}
</span>
