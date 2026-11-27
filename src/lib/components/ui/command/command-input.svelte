<script lang="ts">
	import { Command as CommandPrimitive } from 'bits-ui';
	import SearchIcon from '@lucide/svelte/icons/search';
	import { cn } from '#lib/utils.js';

	let {
		ref = $bindable(null),
		value = $bindable(''),
		class: className,
		...restProps
	}: CommandPrimitive.InputProps = $props();
</script>

<div
	data-slot="command-input-wrapper"
	class="flex h-11 shrink-0 items-center gap-2 rounded-md border border-input bg-background px-3 focus-within:ring-[3px] focus-within:ring-ring/50"
>
	<SearchIcon class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
	<CommandPrimitive.Input
		bind:ref
		bind:value
		data-slot="command-input"
		class={cn(
			// border-0/p-0/focus:ring-0 undo @tailwindcss/forms' input styles; the wrapper draws the box.
			'flex h-full w-full border-0 bg-transparent p-0 text-base shadow-none outline-none placeholder:text-muted-foreground focus:border-0 focus:ring-0 disabled:cursor-not-allowed disabled:opacity-50',
			className
		)}
		{...restProps}
	/>
</div>
