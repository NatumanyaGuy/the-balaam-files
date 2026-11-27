import tailwindcss from '@tailwindcss/vite';
import nodeAdapter from '@sveltejs/adapter-node';
import vercelAdapter from '@sveltejs/adapter-vercel';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		include: ['src/**/*.{test,spec}.ts', 'scripts/**/*.{test,spec}.ts'],
		environment: 'node'
	},
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true,
				experimental: { async: true }
			},

			// Deployed on Vercel (Node functions; Vercel sets VERCEL=1 in its build). Local builds use
			// adapter-node: adapter-vercel writes symlinks, which Windows refuses without Developer Mode.
			// PocketBase runs on PocketHost (POCKETBASE_URL).
			adapter: process.env.VERCEL ? vercelAdapter() : nodeAdapter(),
			experimental: { remoteFunctions: true }
		})
	]
});
