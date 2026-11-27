/**
 * Loads /map in headless Chromium and fails if the console reports the
 * `position-visibility: anchors-visible` deprecation.
 * Needs a dev server: bun run dev --port 5199 --strictPort
 *
 *   SHOT_BASE=http://localhost:5199 bun scripts/check-anchorpop-console.ts
 */
import { chromium } from '@playwright/test';

const BASE = process.env.SHOT_BASE ?? 'http://localhost:5199';
const PATTERN = /anchors-visible|position-visibility/;

const browser = await chromium.launch();
console.log('Chromium', browser.version());

// Warm up the dependency optimiser so the measured load is clean.
const warm = await browser.newPage();
await warm.goto(BASE + '/map', { waitUntil: 'domcontentloaded', timeout: 90000 });
await warm.waitForTimeout(3000);
await warm.close();

const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const messages: string[] = [];
let stage = 'load';
page.on('console', (m) => messages.push(`[${stage}][${m.type()}] ${m.text()}`));
await page.goto(BASE + '/map', { waitUntil: 'domcontentloaded', timeout: 90000 });
await page
	.waitForSelector('canvas.maplibregl-canvas', { state: 'attached', timeout: 15000 })
	.catch(() => {});
await page.waitForTimeout(3000);
stage = 'hover';
// Hover somewhere on the map so the tooltip popover is applied too.
await page.mouse.move(720, 450);
await page.mouse.move(730, 460, { steps: 5 });
await page.waitForTimeout(1500);

const tooltip = await page.evaluate(() => {
	const el = document.querySelector('#district-tooltip');
	return el ? { open: el.matches(':popover-open'), pv: getComputedStyle(el).positionVisibility } : null;
});
console.log('tooltip element after hover:', JSON.stringify(tooltip));
stage = 'reload';
// Chrome's deprecation reports may be delivered outside console events; ask CDP too.
const cdp = await ctx.newCDPSession(page);
const issues: string[] = [];
cdp.on('Audits.issueAdded', (e: any) => {
	const d = e.issue?.details?.deprecationIssueDetails;
	if (d) issues.push(`${d.type}: ${d.message ?? ''}`);
});
await cdp.send('Audits.enable');
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3000);
await browser.close();

const hits = [...messages.filter((m) => PATTERN.test(m)), ...issues.filter((m) => PATTERN.test(m))];
console.log(`console messages: ${messages.length}, deprecation issues: ${issues.length}`);
for (const h of hits) console.log('HIT', h);
if (hits.length) {
	console.error('FAIL: deprecated position-visibility value reported on /map');
	process.exit(1);
}
console.log('PASS: no position-visibility deprecation on /map');
