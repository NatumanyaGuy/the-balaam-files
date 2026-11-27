/**
 * Take screenshots of key pages so the UI can be reviewed by eye.
 * Needs the dev server running (default http://localhost:5173).
 *
 *   bun run shots                 # all pages, desktop + phone
 *   bun run shots /map            # one page
 *
 * Output: scripts/.shots/<name>-<viewport>.png
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const BASE = process.env.SHOT_BASE ?? 'http://localhost:5173';
const OUT = resolve(import.meta.dirname, '.shots');
mkdirSync(OUT, { recursive: true });

const PAGES = process.argv.slice(2).length
	? process.argv.slice(2)
	: ['/', '/map', '/map?sample', '/district/gulu'];
const VIEWPORTS = [
	{ name: 'desktop', width: 1440, height: 900, deviceScaleFactor: 1 },
	{ name: 'phone', width: 390, height: 844, deviceScaleFactor: 2 }
];

// Plain headless Chromium renders MapLibre. Forcing SwiftShader made screenshots time out.
const browser = await chromium.launch();

for (const vp of VIEWPORTS) {
	const ctx = await browser.newContext({
		viewport: { width: vp.width, height: vp.height },
		deviceScaleFactor: vp.deviceScaleFactor
	});
	for (const path of PAGES) {
		const page = await ctx.newPage();
		const errors: string[] = [];
		page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
		page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
		await page.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 90000 });
		// Map pages: wait for the MapLibre canvas, then give it time to draw.
		const hasMap = await page
			.waitForSelector('canvas.maplibregl-canvas', { state: 'attached', timeout: 15000 })
			.then(
				() => true,
				() => false
			);
		await page.waitForTimeout(hasMap ? 3000 : 1200);
		const name =
			(path === '/' ? 'home' : path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')) +
			`-${vp.name}`;
		await page.screenshot({ path: resolve(OUT, `${name}.png`), timeout: 60000 });
		console.log(`${name}.png${errors.length ? `  (${errors.length} errors: ${errors[0]})` : ''}`);
		await page.close();
	}
	await ctx.close();
}
await browser.close();
