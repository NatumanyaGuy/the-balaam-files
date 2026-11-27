/**
 * Captures the district tooltip's computed values on /map in headless Chromium.
 *   SHOT_BASE=http://localhost:5199 bun scripts/check-anchorpop-preservation.ts          # compare with baseline
 *   SHOT_BASE=http://localhost:5199 bun scripts/check-anchorpop-preservation.ts --write  # (re)write baseline
 * Baseline: scripts/.shots/anchorpop-tooltip-baseline.json. Needs a dev server on port 5199.
 * Compared fields: top, left, pointer-events, background, rect, text. position-visibility is
 * recorded, but may change from anchors-visible to anchor-visible after the fix.
 */
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const BASE = process.env.SHOT_BASE ?? 'http://localhost:5199';
const FILE = new URL('./.shots/anchorpop-tooltip-baseline.json', import.meta.url);
const write = process.argv.includes('--write');

const browser = await chromium.launch();
const warm = await browser.newPage();
await warm.goto(BASE + '/map', { waitUntil: 'domcontentloaded', timeout: 90000 });
await warm.waitForTimeout(3000);
await warm.close();

const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await page.goto(BASE + '/map', { waitUntil: 'domcontentloaded', timeout: 90000 });
await page.waitForSelector('canvas.maplibregl-canvas', { state: 'attached', timeout: 15000 });
await page.waitForTimeout(3000);

const read = () =>
	page.evaluate(() => {
		const el = document.querySelector('#district-tooltip') as HTMLElement | null;
		if (!el || !el.matches(':popover-open')) return null;
		const cs = getComputedStyle(el);
		const r = el.getBoundingClientRect();
		return {
			top: cs.top,
			left: cs.left,
			pointerEvents: cs.pointerEvents,
			background: cs.backgroundColor,
			positionVisibility: cs.positionVisibility,
			rect: { x: r.x, y: r.y, width: r.width, height: r.height },
			text: el.textContent?.trim().replace(/\s+/g, ' ') ?? ''
		};
	});

// Sweep the map until a district is under the cursor and the tooltip opens.
let obs: Awaited<ReturnType<typeof read>> = null;
let at = { x: 0, y: 0 };
outer: for (let y = 300; y <= 600; y += 50) {
	for (let x = 500; x <= 900; x += 50) {
		await page.mouse.move(x, y, { steps: 3 });
		await page.waitForTimeout(250);
		obs = await read();
		if (obs) {
			at = { x, y };
			break outer;
		}
	}
}
await browser.close();
if (!obs) {
	console.error('FAIL: tooltip never opened');
	process.exit(1);
}
const current = { mouse: at, ...obs };
console.log(JSON.stringify(current, null, 2));

if (write) {
	mkdirSync(new URL('./.shots/', import.meta.url), { recursive: true });
	writeFileSync(FILE, JSON.stringify(current, null, 2) + '\n');
	console.log('baseline written');
} else {
	if (!existsSync(FILE)) {
		console.error('FAIL: no baseline');
		process.exit(1);
	}
	const base = JSON.parse(readFileSync(FILE, 'utf8'));
	const keys = ['top', 'left', 'pointerEvents', 'background', 'rect', 'text'] as const;
	const diffs = keys.filter((k) => JSON.stringify(base[k]) !== JSON.stringify((current as any)[k]));
	if (diffs.length) {
		console.error('FAIL: changed vs baseline:', diffs.join(', '));
		process.exit(1);
	}
	console.log('PASS: tooltip matches baseline (position-visibility was', base.positionVisibility, 'now', current.positionVisibility + ')');
}
