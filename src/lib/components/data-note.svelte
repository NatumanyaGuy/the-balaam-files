<!--
	The note shown on every page, modelled on Transparency International's Health Atlas.
-->
<script lang="ts">
	let { class: className = '' }: { class?: string } = $props();
</script>

<aside aria-label="How to read this archive" class="text-xs leading-relaxed text-muted-foreground {className}">
	<p>
		<span class="font-medium text-foreground">How to read this.</span>
		Story counts do not measure how much corruption exists. Tags are not accusations. Everything here
		comes from news reports. <a href="/about" class="underline underline-offset-2 hover:text-foreground">About the data</a>
	</p>
</aside>
