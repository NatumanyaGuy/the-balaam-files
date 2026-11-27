<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
	let busy = $state(false);
</script>

<svelte:head>
	<title>Admin login · The Balaam Files</title>
</svelte:head>

<main class="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-6">
	<h1 class="font-display text-3xl font-semibold">Admin</h1>
	<p class="text-muted-foreground mt-1 text-sm">Sign in with your PocketBase superuser account.</p>

	<form
		method="POST"
		class="mt-8 space-y-4"
		use:enhance={() => {
			busy = true;
			return async ({ update }) => {
				await update();
				busy = false;
			};
		}}
	>
		<div class="space-y-1.5">
			<label for="email" class="text-sm">Email</label>
			<Input id="email" name="email" type="email" autocomplete="username" required value={form?.email ?? ''} />
		</div>
		<div class="space-y-1.5">
			<label for="password" class="text-sm">Password</label>
			<Input id="password" name="password" type="password" autocomplete="current-password" required />
		</div>

		{#if form?.message}
			<p role="alert" class="text-destructive text-sm">{form.message}</p>
		{/if}

		<Button type="submit" class="w-full" disabled={busy}>
			{busy ? 'Signing in…' : 'Sign in'}
		</Button>
	</form>
</main>
