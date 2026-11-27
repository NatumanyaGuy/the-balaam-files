/**
 * Journey mode in headless Chromium, on the sample data (dev server only).
 * Needs a dev server: bun run dev --port 5199 --strictPort
 *
 *   SHOT_BASE=http://localhost:5199 bun scripts/check-journey.ts
 *
 * Desktop: the slideshow controls over the map (full-height shaded edges naming their target
 * and hidden at the ends, Exit and progress at the top left, no Play), stepping (URL, no extra
 * history, no server reload, focus, animation), Back and Exit leave the journey, shared and
 * unknown ?stop= links, arrow keys, keyboard route to the controls, story dialog through
 * history, no overlaps.
 * Reduced motion: no animations when stepping, progress still shown.
 * Phone: panel over the map, round arrows, progress and legend without overlaps, swipe on
 * the panel header (left = next, right = previous, vertical drags and the story row don't
 * step), story drawer and Back order, no page errors.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, type CDPSession, type Page } from '@playwright/test';

const BASE = process.env.SHOT_BASE ?? 'http://localhost:5199';
const OUT = resolve(import.meta.dirname, '.shots');
mkdirSync(OUT, { recursive: true });

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : detail ? `  (${detail})` : ''}`);
	if (!ok) failed++;
};

const stopNumber = async (page: Page) => Number(/Stop (\d+) of/.exec((await page.locator('[data-journey-bar]').textContent()) ?? '')?.[1] ?? NaN);
const totalStops = async (page: Page) => Number(/of (\d+)/.exec((await page.locator('[data-journey-bar]').textContent()) ?? '')?.[1] ?? NaN);
const headingText = async (page: Page) => (await page.locator('[data-journey-header] h2').first().textContent())?.trim() ?? '';
const stopParam = (page: Page) => new URL(page.url()).searchParams.get('stop');
const settle = (page: Page, ms = 900) => page.waitForTimeout(ms);
const back = async (page: Page) => {
	await page.evaluate(() => history.back());
	await settle(page, 1300);
};
function watchErrors(page: Page) {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
	page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
	return errors;
}

type Box = { x: number; y: number; width: number; height: number };
const overlaps = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
/** Bounding boxes of the controls and what they must keep clear of. Missing ones are skipped. */
async function boxes(page: Page) {
	return page.evaluate(() => {
		const box = (el: Element | null | undefined) => {
			if (!el) return null;
			const r = el.getBoundingClientRect();
			return r.width > 0 && r.height > 0 ? { x: r.x, y: r.y, width: r.width, height: r.height } : null;
		};
		const legend = [...document.querySelectorAll('ul')].find((u) => u.getAttribute('aria-label') === 'Legend: journey stops')?.parentElement;
		return {
			prev: box(document.querySelector('[data-journey-prev]')),
			next: box(document.querySelector('[data-journey-next]')),
			bar: box(document.querySelector('[data-journey-bar]')),
			legend: box(legend),
			zoom: box(document.querySelector('.maplibregl-ctrl-group')),
			trigger: box(document.querySelector('[data-sidebar=trigger]')),
			panel: box(document.querySelector('section[aria-label="The journey"]'))
		};
	});
}
function checkNoOverlaps(label: string, b: Record<string, Box | null>, pairs: [string, string][]) {
	const hits = pairs.filter(([a, c]) => b[a] && b[c] && overlaps(b[a]!, b[c]!)).map(([a, c]) => `${a}/${c}`);
	check(`${label}: controls do not overlap the legend, zoom, sidebar button or panel`, hits.length === 0, hits.join(', '));
}

/** A slow touch swipe, dispatched as real touch input so the browser applies touch-action. */
async function swipe(cdp: CDPSession, x0: number, y0: number, x1: number, y1: number, steps = 16) {
	const touch = (type: string, x: number, y: number) =>
		cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
	await touch('touchStart', x0, y0);
	for (let i = 1; i <= steps; i++) {
		await touch('touchMove', x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps);
		await new Promise((r) => setTimeout(r, 16));
	}
	await touch('touchEnd', x1, y1);
	await new Promise((r) => setTimeout(r, 1300));
}

const browser = await chromium.launch();
const warm = await browser.newPage();
await warm.goto(BASE + '/journey?sample', { waitUntil: 'domcontentloaded', timeout: 90000 });
await warm.waitForTimeout(3000);
await warm.close();

/* -------------------------------- desktop -------------------------------- */
{
	const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
	const page = await ctx.newPage();
	const errors = watchErrors(page);
	const dataRequests: string[] = [];
	page.on('request', (r) => r.url().includes('__data.json') && dataRequests.push(r.url()));

	// Enter from the map sidebar link, so Back has /map to return to.
	await page.goto(BASE + '/map?sample', { waitUntil: 'domcontentloaded' });
	await page.waitForSelector('[data-testid=map-loading]', { state: 'detached', timeout: 30000 });
	await page.getByRole('link', { name: /Follow the journey/ }).click();
	await page.waitForURL(/\/journey/);
	await page.waitForSelector('#journey-controls');
	await settle(page, 1500);
	const total = await totalStops(page);
	check('the journey opens at stop 1', (await stopNumber(page)) === 1);
	check('the sample journey has several stops', total >= 5, String(total));
	check('the map legend shows the journey states', (await page.getByText('Current stop', { exact: false }).count()) > 0 && (await page.getByText('Not reached yet').count()) > 0);
	check('the panel has no stepping buttons of its own', (await page.locator('[data-sidebar=content] button', { hasText: /^(Next|Previous|Play)/ }).count()) === 0);
	check('no Previous arrow at the first stop', (await page.locator('[data-journey-prev]').count()) === 0);
	const nextLabel = (await page.locator('[data-journey-next]').getAttribute('aria-label')) ?? '';
	check('the Next arrow names the stop it goes to', /^Next stop: .+, \d{1,2} \w{3} \d{4}/.test(nextLabel), nextLabel);
	check('its accessible name is the same', (await page.getByRole('button', { name: nextLabel, exact: true }).count()) === 1);
	const nameStyle = await page.evaluate(() => {
		const el = document.querySelector('[data-journey-next] [data-journey-arrow-name]')!;
		const kicker = el.previousElementSibling!;
		const s = getComputedStyle(el);
		return { family: s.fontFamily, weight: Number(s.fontWeight), size: parseFloat(s.fontSize), kickerSize: parseFloat(getComputedStyle(kicker).fontSize), kicker: kicker.textContent?.trim() };
	});
	check('the district is the main line: display face, bold, larger than the kicker', /Fraunces/.test(nameStyle.family) && nameStyle.weight >= 600 && nameStyle.size > nameStyle.kickerSize * 1.5, JSON.stringify(nameStyle));
	check('the kicker reads "Next stop"', nameStyle.kicker === 'Next stop', String(nameStyle.kicker));

	const lengthBefore = await page.evaluate(() => history.length);
	dataRequests.length = 0;
	await page.locator('[data-journey-next]').click();
	await settle(page);
	check('the Next arrow goes to stop 2', (await stopNumber(page)) === 2);
	check('the new stop is the one the arrow named', nextLabel.startsWith(`Next stop: ${await headingText(page)},`), `${nextLabel} vs ${await headingText(page)}`);
	check('the URL names the stop', !!stopParam(page), page.url());
	check('stepping replaces the history entry', (await page.evaluate(() => history.length)) === lengthBefore);
	check('stepping does not reload every stop from the server', dataRequests.length === 0, dataRequests.join(', '));
	check('focus stays on the Next arrow after a click', await page.evaluate(() => document.activeElement?.hasAttribute('data-journey-next') ?? false));
	check('the Previous arrow appears after the first stop', (await page.locator('[data-journey-prev]').count()) === 1);
	await settle(page, 600);
	const w1 = await page.evaluate(() => (document.querySelector('[data-journey-progress]') as HTMLElement).getBoundingClientRect().width);
	check('the progress bar has moved on from stop 1', w1 > 0, String(w1));
	check('there is no Play button', (await page.getByRole('button', { name: /^(Play|Pause)$/ }).count()) === 0);
	check('the sidebar has no how-to instructions', (await page.getByText('Use the arrows at the sides of the map').count()) === 0);
	const d = await boxes(page);
	const mapBox = (await page.locator('.maplibregl-map').boundingBox())!;
	check('Exit and the progress sit at the top left of the map', !!d.bar && d.bar.x - mapBox.x < 24 && d.bar.y - mapBox.y < 24, JSON.stringify(d.bar));
	check('the Exit button is there', (await page.locator('[data-journey-exit]').count()) === 1);
	check(
		'wide screens: Previous is a tall shaded edge at the left of the map',
		!!d.prev && Math.abs(d.prev.x - mapBox.x) < 2 && d.prev.height > mapBox.height * 0.5,
		JSON.stringify(d.prev)
	);
	check(
		'wide screens: Next is a tall shaded edge at the right of the map',
		!!d.next && Math.abs(d.next.x + d.next.width - (mapBox.x + mapBox.width)) < 2 && d.next.height > mapBox.height * 0.5,
		JSON.stringify(d.next)
	);
	check(
		'wide screens: the edges are not solid buttons (no round button background)',
		await page.evaluate(() => getComputedStyle(document.querySelector('[data-journey-next]')!).backgroundColor === 'rgba(0, 0, 0, 0)')
	);
	checkNoOverlaps('desktop', d, [
		['prev', 'legend'], ['prev', 'bar'], ['next', 'zoom'], ['next', 'trigger'], ['bar', 'trigger'], ['bar', 'legend'], ['prev', 'next']
	]);
	await settle(page, 1200);
	await page.screenshot({ path: resolve(OUT, 'journey-desktop.png') });

	await page.locator('[data-journey-next]').click();
	// Svelte runs transitions as Web Animations; the step lands a moment after the click.
	const animating = await page
		.waitForFunction(() => document.getAnimations().some((a) => Number(a.effect?.getTiming().duration) > 100), null, { timeout: 2000, polling: 16 })
		.then(() => true, () => false);
	check('the next stop animates in', animating);
	await settle(page);
	const third = stopParam(page);
	await page.locator('[data-journey-prev]').click();
	await settle(page);
	check('the Previous arrow goes back a stop', (await stopNumber(page)) === 2);

	// Keys step and move focus to the heading; from there a button leads to the controls.
	await page.locator('[data-journey-header] h2').focus();
	await page.keyboard.press('ArrowRight');
	await settle(page);
	check('the right arrow key steps forward', (await stopNumber(page)) === 3);
	await page.keyboard.press('ArrowLeft');
	await settle(page);
	check('the left arrow key steps back', (await stopNumber(page)) === 2);
	check('after a key step, focus is on the stop heading', await page.evaluate(() => document.activeElement?.tagName === 'H2'));
	await page.keyboard.press('Tab');
	const skip = await page.evaluate(() => document.activeElement?.textContent?.trim());
	check('Tab from the heading reaches "Go to the journey controls"', skip === 'Go to the journey controls', String(skip));
	await page.keyboard.press('Enter');
	check('which moves focus into the controls over the map', await page.evaluate(() => !!document.activeElement?.closest('#journey-controls')));

	// A story opens as a shallow entry: Back closes it and keeps the stop.
	await page.locator('[data-sidebar=content] button[aria-haspopup=dialog]').first().click();
	await settle(page);
	check('a story opens in a dialog', (await page.locator('[role=dialog][data-state=open]').count()) === 1);
	await page.keyboard.press('ArrowRight');
	await settle(page, 600);
	check('arrow keys do not step while a story is open', (await stopNumber(page)) === 2);
	await back(page);
	check('Back closes the story and stays on the stop', (await page.locator('[role=dialog][data-state=open]').count()) === 0 && (await stopNumber(page)) === 2);

	await back(page);
	check('Back leaves the journey', new URL(page.url()).pathname === '/map', page.url());

	// Exit returns to the page the journey was opened from.
	await page.waitForSelector('[data-testid=map-loading]', { state: 'detached', timeout: 30000 });
	await page.getByRole('link', { name: /Follow the journey/ }).click();
	await page.waitForURL(/\/journey/);
	await page.waitForSelector('#journey-controls');
	await settle(page, 1000);
	await page.locator('[data-journey-next]').click();
	await settle(page);
	const lengthAtExit = await page.evaluate(() => history.length);
	await page.locator('[data-journey-exit]').click();
	await settle(page, 1300);
	check('Exit goes back to the map it was opened from', new URL(page.url()).pathname === '/map', page.url());
	check('Exit adds no history entry', (await page.evaluate(() => history.length)) === lengthAtExit);
	check('the controls leave with the journey', (await page.locator('#journey-controls').count()) === 0);

	// Shared, unknown and last-stop links.
	await page.goto(`${BASE}/journey?stop=${third}&sample`, { waitUntil: 'domcontentloaded' });
	await page.waitForSelector('#journey-controls');
	await settle(page, 1500);
	check('a shared ?stop= link opens that stop', (await stopNumber(page)) === 3);
	await page.goto(`${BASE}/journey?stop=nowhere&sample`, { waitUntil: 'domcontentloaded' });
	await page.waitForSelector('#journey-controls');
	await settle(page, 1500);
	check('an unknown stop opens stop 1', (await stopNumber(page)) === 1);

	// Opened directly (a shared link), Exit has no page of this site to go back to: the map.
	await page.locator('[data-journey-exit]').click();
	await settle(page, 1500);
	check('Exit from a shared link goes to the map', new URL(page.url()).pathname === '/map', page.url());

	// Last stop: no Next arrow.
	const lastId = await page.evaluate(async () => {
		const r = await fetch('/journey/__data.json?sample');
		return (await r.text()).match(/"(\d{4}-\d{2}-\d{2}-[a-z0-9-]+)"/g)?.at(-1)?.replaceAll('"', '') ?? '';
	});
	await page.goto(`${BASE}/journey?stop=${lastId}&sample`, { waitUntil: 'domcontentloaded' });
	await page.waitForSelector('#journey-controls');
	await settle(page, 1500);
	const atLast = (await stopNumber(page)) === total;
	check('the last stop has no Next arrow', atLast && (await page.locator('[data-journey-next]').count()) === 0, `stop ${await stopNumber(page)} of ${total}`);
	const full = await page.evaluate(() => {
		const bar = document.querySelector('[data-journey-progress]') as HTMLElement;
		return bar.getBoundingClientRect().width / (bar.parentElement as HTMLElement).getBoundingClientRect().width;
	});
	check('the progress bar is full at the last stop', atLast && full > 0.99, full.toFixed(2));

	check('desktop: no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
	await ctx.close();
}

/* ------------------------------ reduced motion ------------------------------ */
{
	const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
	const page = await ctx.newPage();
	await page.goto(BASE + '/journey?sample', { waitUntil: 'domcontentloaded' });
	await page.waitForSelector('#journey-controls');
	await settle(page, 2000);
	check('reduced motion: "Stop n of N" and the progress bar show', (await stopNumber(page)) === 1 && (await page.locator('[role=progressbar]').count()) === 1);
	await page.locator('[data-journey-next]').click();
	// Watch the whole step. layout.css shortens CSS transitions to 0.01 ms here, so only count
	// animations that would actually be seen.
	await page.evaluate(() => {
		(window as unknown as { __seen: number }).__seen = 0;
		const t0 = performance.now();
		const tick = () => {
			(window as unknown as { __seen: number }).__seen += document.getAnimations().filter((a) => Number(a.effect?.getTiming().duration) > 1).length;
			if (performance.now() - t0 < 1500) requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	});
	await settle(page, 1700);
	const moving = await page.evaluate(() => (window as unknown as { __seen: number }).__seen);
	check('reduced motion: stepping runs no animations', moving === 0, `${moving} seen`);
	check('reduced motion: the Next arrow still steps', (await stopNumber(page)) === 2);
	await ctx.close();
}

/* --------------------------------- phone --------------------------------- */
{
	const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
	const page = await ctx.newPage();
	const errors = watchErrors(page);
	const cdp = await ctx.newCDPSession(page);
	await page.goto(BASE + '/map?sample', { waitUntil: 'domcontentloaded' });
	await page.waitForSelector('[data-testid=map-loading]', { state: 'detached', timeout: 30000 });
	await page.goto(BASE + '/journey?sample', { waitUntil: 'domcontentloaded' });
	const panel = page.locator('section[aria-label="The journey"]');
	await panel.waitFor({ timeout: 15000 });
	await page.waitForSelector('#journey-controls');
	await settle(page, 1500);
	check('phone: the journey is a panel over the map', (await panel.count()) === 1 && (await stopNumber(page)) === 1);
	const pbox = (await panel.boundingBox())!;
	check('phone: the panel leaves most of the map visible', pbox.height < 844 * 0.6, `${Math.round(pbox.height)}px`);
	check('phone: the panel sits at the bottom', Math.abs(pbox.y + pbox.height - 844) < 2);

	await page.locator('[data-journey-next]').tap();
	await settle(page, 1300);
	check('phone: the Next arrow steps', (await stopNumber(page)) === 2);
	const b = await boxes(page);
	check('phone: Exit and the progress sit at the top left', !!b.bar && b.bar.x < 24 && b.bar.y < 24, JSON.stringify(b.bar));
	check('phone: the legend sits above the panel', !!b.legend && !!b.panel && b.legend.y + b.legend.height <= b.panel.y + 1);
	check('phone: the arrows are round buttons, not full-height edges', !!b.next && b.next.height < 140, JSON.stringify(b.next));
	checkNoOverlaps('phone', b, [
		['prev', 'legend'], ['next', 'legend'], ['prev', 'bar'], ['next', 'bar'], ['prev', 'panel'], ['next', 'panel'],
		['legend', 'panel'], ['bar', 'trigger'], ['prev', 'trigger'], ['next', 'trigger'], ['prev', 'next']
	]);
	await settle(page, 1800);
	await page.screenshot({ path: resolve(OUT, 'journey-phone.png') });

	// A story opens in an 85% drawer; Back closes it and keeps the stop.
	const drawers = () => page.evaluate(() => [...document.querySelectorAll('[data-slot=drawer-content]')].filter((e) => e.getAttribute('data-state') !== 'closed').length);
	await panel.locator('button[aria-haspopup=dialog]').first().tap();
	await settle(page, 1300);
	check('phone: a story opens in a drawer', (await drawers()) === 1);
	const h = await page.evaluate(() => document.querySelector('[data-slot=drawer-content]')?.getBoundingClientRect().height ?? 0);
	check('phone: the story drawer is 85% of the screen', Math.abs(h / 844 - 0.85) < 0.02, `${Math.round((h / 844) * 100)}%`);
	await back(page);
	check('phone: Back closes the story and keeps the stop', (await drawers()) === 0 && (await stopNumber(page)) === 2);

	// Swipes on the panel header.
	const header = (await page.locator('[data-journey-header]').boundingBox())!;
	const hy = header.y + header.height / 2;
	await swipe(cdp, 300, hy, 120, hy + 8);
	check('phone: swiping the header left goes to the next stop', (await stopNumber(page)) === 3);
	check('phone: after a swipe, focus is on the stop heading', await page.evaluate(() => document.activeElement?.tagName === 'H2'));
	await swipe(cdp, 100, hy, 280, hy - 6);
	check('phone: swiping it right goes back a stop', (await stopNumber(page)) === 2);
	await swipe(cdp, 200, hy, 230, hy - 160);
	check('phone: a mostly vertical drag on the header does not step', (await stopNumber(page)) === 2);
	const cards = (await panel.locator('ul[aria-label="Stories at this stop"]').boundingBox())!;
	await swipe(cdp, 320, cards.y + 40, 60, cards.y + 44);
	check('phone: a sideways swipe on the story row does not step', (await stopNumber(page)) === 2);

	// After the raw touch swipes (sent through this script's own DevTools session), Playwright's
	// tap (another session) is unreliable in emulated Chrome, even after gestures the app never
	// handles. So the tap was checked before the swipes; here a click confirms nothing in the
	// app is left stuck by a swipe.
	await panel.locator('button[aria-haspopup=dialog]').first().click();
	await settle(page, 1300);
	check('phone: after swipes, a story still opens', (await drawers()) === 1);
	await back(page);
	check('phone: and Back closes it, keeping the stop', (await drawers()) === 0 && (await stopNumber(page)) === 2);

	// The district list sheet still lists districts, not the journey.
	// click, not tap: see the note above about taps after raw touch swipes.
	await page.locator('[data-sidebar=trigger]').first().click();
	await settle(page);
	check('phone: the sheet shows the district list', (await page.getByPlaceholder('Search districts').count()) === 1);
	await back(page);

	check('phone: no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
	await ctx.close();
}

await browser.close();
console.log(failed ? `\n${failed} check(s) failed.` : '\nAll checks passed.');
process.exit(failed ? 1 : 0);
