/**
 * Phone case-file drawer and the map loading indicator, in headless Chromium.
 * Needs a dev server: bun run dev --port 5199 --strictPort
 *
 *   SHOT_BASE=http://localhost:5199 bun scripts/check-phone-drawer.ts
 *
 * Checks: the loading overlay is in the server HTML and gone after the map mounts; the
 * drawer opens at about 85% of the screen; its content scrolls by touch at the open height
 * and at the peek height (the last block can be brought fully on screen); the drawer can be
 * dragged by its header down to the peek height; no page errors (a bad fitBounds would throw).
 * Uses ?sample (dev server only).
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, type CDPSession, type Page } from '@playwright/test';

const BASE = process.env.SHOT_BASE ?? 'http://localhost:5199';
const OUT = resolve(import.meta.dirname, '.shots');
mkdirSync(OUT, { recursive: true });
const W = 390;
const H = 844;

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : detail ? `  (${detail})` : ''}`);
	if (!ok) failed++;
};

/** A slow touch swipe, so vaul reads it as a drag or a scroll rather than a fling. */
async function swipe(cdp: CDPSession, x: number, y0: number, y1: number, steps = 24) {
	const touch = (type: string, y: number) =>
		cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
	await touch('touchStart', y0);
	for (let i = 1; i <= steps; i++) {
		await touch('touchMove', y0 + ((y1 - y0) * i) / steps);
		await new Promise((r) => setTimeout(r, 16));
	}
	await new Promise((r) => setTimeout(r, 120));
	await touch('touchEnd', y1);
	await new Promise((r) => setTimeout(r, 900));
}

/** Drawers (case file, story) currently open, ignoring ones animating out. */
const openDrawers = (page: Page) =>
	page.evaluate(() => [...document.querySelectorAll('[data-slot=drawer-content]')].filter((e) => e.getAttribute('data-state') !== 'closed').length);
/** History moves through shallow entries are same-document, so don't wait for a load. */
const back = async (page: Page) => {
	await page.evaluate(() => history.back());
	await page.waitForTimeout(1300);
};
const forward = async (page: Page) => {
	await page.evaluate(() => history.forward());
	await page.waitForTimeout(1300);
};

const drawerTop = (page: Page) =>
	page.evaluate(() => document.querySelector('[data-slot=drawer-content]')!.getBoundingClientRect().top);

const browser = await chromium.launch();

// Warm up the dependency optimiser.
const warm = await browser.newPage();
await warm.goto(BASE + '/map?sample', { waitUntil: 'domcontentloaded', timeout: 90000 });
await warm.waitForTimeout(3000);
await warm.close();

const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

/* ----------------------------- loading indicator ----------------------------- */
{
	const page = await ctx.newPage();
	const html = await (await page.request.get(BASE + '/map?sample')).text();
	check('the loading overlay is in the server-rendered HTML', html.includes('data-testid="map-loading"') && html.includes('/kiro-color.svg'));
	check('it has a status role and screen-reader text', /role="status"/.test(html) && html.includes('Loading map'));
	await page.goto(BASE + '/map?sample', { waitUntil: 'commit' });
	await page.screenshot({ path: resolve(OUT, 'map-loading-phone.png') }).catch(() => {});
	await page.waitForSelector('canvas.maplibregl-canvas', { state: 'attached', timeout: 30000 });
	await page.waitForSelector('[data-testid=map-loading]', { state: 'detached', timeout: 15000 }).then(
		() => check('the overlay is removed once the map has loaded', true),
		() => check('the overlay is removed once the map has loaded', false, 'still attached')
	);
	await page.close();
}

/* --------------------------------- drawer --------------------------------- */
{
	const page = await ctx.newPage();
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
	page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
	const cdp = await ctx.newCDPSession(page);

	await page.goto(BASE + '/district/gulu?sample', { waitUntil: 'domcontentloaded', timeout: 90000 });
	await page.waitForSelector('[data-slot=drawer-content]', { timeout: 30000 });
	await page.waitForSelector('[data-vaul-no-drag] a[href="/about"]', { timeout: 15000 });
	await page.waitForTimeout(1500);
	await page.screenshot({ path: resolve(OUT, 'drawer-open-phone.png') });

	const openTop = await drawerTop(page);
	const visible = H - openTop;
	check('the drawer opens at about 95% of the screen', Math.abs(visible / H - 0.95) < 0.03, `${Math.round((visible / H) * 100)}%`);
	check('a direct landing keeps the district URL', new URL(page.url()).pathname === '/district/gulu', page.url());

	const scroller = '[data-vaul-no-drag]';
	const metrics = () =>
		page.evaluate((sel) => {
			const s = document.querySelector(sel) as HTMLElement;
			const note = document.querySelector(`${sel} aside`)!.getBoundingClientRect();
			return { top: s.scrollTop, noteBottom: note.bottom, noteTop: note.top };
		}, scroller);

	// Open height. Two sample stories may fit, so add filler to force an overflow.
	await page.evaluate((sel) => {
		const f = document.createElement('div');
		f.id = 'filler';
		f.style.height = '900px';
		document.querySelector(sel)!.appendChild(f);
	}, scroller);
	await swipe(cdp, 200, 700, 150);
	await swipe(cdp, 200, 700, 150);
	let m = await metrics();
	check('open height: the content scrolls by touch', m.top > 0, `scrollTop ${m.top}`);
	check('open height: the drawer did not move while scrolling', Math.abs((await drawerTop(page)) - openTop) < 2);
	const fillerBottom = await page.evaluate(() => document.getElementById('filler')!.getBoundingClientRect().bottom);
	check('open height: the end of the content reaches the bottom of the screen', fillerBottom <= H + 1 && fillerBottom > H - 160, `bottom ${Math.round(fillerBottom)}`);
	await page.evaluate(() => document.getElementById('filler')?.remove());
	await page.evaluate((sel) => ((document.querySelector(sel) as HTMLElement).scrollTop = 0), scroller);

	// Drag by the header down to the peek height.
	const header = await page.evaluate(() => {
		const b = [...document.querySelectorAll('[data-slot=drawer-content] button')].find((x) => /Back to the map/.test(x.textContent ?? ''))!;
		const r = b.getBoundingClientRect();
		return { x: r.right + 40, y: r.top + r.height / 2 };
	});
	await swipe(cdp, header.x, header.y, header.y + 420, 40);
	const peekTop = await drawerTop(page);
	check('dragging the header moves the drawer to the peek height', Math.abs((H - peekTop) / H - 0.45) < 0.04, `${Math.round(((H - peekTop) / H) * 100)}%`);
	await page.screenshot({ path: resolve(OUT, 'drawer-peek-phone.png') });

	// Peek height: the content is taller than what is on screen, so it must scroll.
	await page.evaluate((sel) => {
		const f = document.createElement('div');
		f.id = 'filler';
		f.style.height = '300px';
		document.querySelector(sel)!.appendChild(f);
	}, scroller);
	await swipe(cdp, 200, H - 60, H - 380);
	await swipe(cdp, 200, H - 60, H - 380);
	m = await metrics();
	check('peek height: the content scrolls by touch', m.top > 0, `scrollTop ${m.top}`);
	const peekFillerBottom = await page.evaluate(() => document.getElementById('filler')!.getBoundingClientRect().bottom);
	check('peek height: the end of the content reaches the bottom of the screen', peekFillerBottom <= H + 1 && peekFillerBottom > H - 160, `bottom ${Math.round(peekFillerBottom)}`);
	await page.evaluate(() => document.getElementById('filler')?.remove());
	await page.screenshot({ path: resolve(OUT, 'drawer-peek-scrolled-phone.png') });

	await page.waitForTimeout(1500);

	// The direct landing put /map behind the drawer: Back closes the drawer, the URL is /map.
	await back(page);
	check('direct landing: Back closes the drawer', (await openDrawers(page)) === 0, `${await openDrawers(page)} open`);
	check('direct landing: Back shows /map', new URL(page.url()).pathname === '/map', page.url());
	await page.reload({ waitUntil: 'domcontentloaded' });
	await page.waitForTimeout(1500);
	check('reloading /map after that does not reopen the drawer', (await openDrawers(page)) === 0);
	await page.goto(BASE + '/district/gulu?sample', { waitUntil: 'domcontentloaded' });
	await page.waitForSelector('[data-slot=drawer-content] [data-vaul-no-drag]', { timeout: 15000 });
	await page.reload({ waitUntil: 'domcontentloaded' });
	await page.waitForSelector('[data-slot=drawer-content] [data-vaul-no-drag]', { timeout: 15000 }).then(
		() => check('reloading a district link still opens the district', true),
		() => check('reloading a district link still opens the district', false)
	);
	await page.waitForTimeout(1000);
	check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
	await page.close();
}

/* ------------------- normal phone flow: open, story, close, reopen ------------------- */
{
	const page = await ctx.newPage();
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
	page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
	const cdp = await ctx.newCDPSession(page);
	await page.goto(BASE + '/map?sample', { waitUntil: 'domcontentloaded', timeout: 90000 });
	await page.waitForSelector('[data-testid=map-loading]', { state: 'detached', timeout: 30000 });

	// Open Gulu from the district list sheet (the same links as the map).
	const openFromList = async () => {
		await page.locator('[data-sidebar=trigger]').first().click();
		const search = page.getByPlaceholder('Search districts');
		await search.fill('Gulu');
		await page.getByRole('option', { name: /^Gulu/ }).first().waitFor({ timeout: 10000 });
		await search.press('Enter');
		await page.waitForSelector('[data-slot=drawer-content] [data-vaul-no-drag]', { timeout: 15000 });
		await page.waitForTimeout(1500);
	};
	await openFromList();

	const openStoryCard = async () => {
		await page.locator('[data-vaul-no-drag] button[aria-haspopup=dialog]').first().click();
		await page.waitForTimeout(1200);
	};

	// The nested story drawer opens on top, at 85% of the screen.
	await openStoryCard();
	check('a story opens in a drawer stacked on the case file', (await openDrawers(page)) === 2, `${await openDrawers(page)} drawers`);
	const storyH = await page.evaluate(() => document.querySelectorAll('[data-slot=drawer-content]')[1].getBoundingClientRect().height);
	check('the story drawer is about 85% of the screen', Math.abs(storyH / H - 0.85) < 0.02, `${Math.round((storyH / H) * 100)}%`);

	// Back closes the story first, then the district.
	await back(page);
	check('Back closes the story and keeps the case file', (await openDrawers(page)) === 1, `${await openDrawers(page)} open`);
	check('the case file is still at the open height', Math.abs((H - (await drawerTop(page))) / H - 0.95) < 0.03);
	await forward(page);
	check('Forward reopens the story', (await openDrawers(page)) === 2, `${await openDrawers(page)} open`);
	await page.keyboard.press('Escape');
	await page.waitForTimeout(1200);
	check('a story restored by Forward still closes with Esc', (await openDrawers(page)) === 1, `${await openDrawers(page)} open`);
	await back(page);
	check('a second Back closes the district drawer', (await openDrawers(page)) === 0, `${await openDrawers(page)} open`);
	check('and the URL is /map again', new URL(page.url()).pathname === '/map', page.url());

	// Esc closes the story through history: one more Back then closes the district.
	await openFromList();
	await openStoryCard();
	await page.keyboard.press('Escape');
	await page.waitForTimeout(1200);
	check('Esc closes the story only', (await openDrawers(page)) === 1, `${await openDrawers(page)} open`);
	await back(page);
	check('after Esc, one Back closes the district', (await openDrawers(page)) === 0, `${await openDrawers(page)} open`);

	// Swiping the story drawer down closes it through history too.
	await openFromList();
	await openStoryCard();
	await page.waitForTimeout(400);
	const storyTop = await page.evaluate(() => document.querySelectorAll('[data-slot=drawer-content]')[1].getBoundingClientRect().top);
	await swipe(cdp, 200, storyTop + 12, storyTop + 520, 30);
	await page.waitForTimeout(600);
	check('swiping the story drawer down closes the story only', (await openDrawers(page)) === 1, `${await openDrawers(page)} open`);
	check('the story is gone from history state', await page.evaluate(() => !(history.state?.['sveltekit:states']?.story)));
	await back(page);
	check('after a swipe, one Back closes the district', (await openDrawers(page)) === 0, `${await openDrawers(page)} open`);

	// "Back to the map" closes the district.
	await openFromList();
	check('opened from /map, the drawer is at about 95%', Math.abs((H - (await drawerTop(page))) / H - 0.95) < 0.03, `${Math.round(((H - (await drawerTop(page))) / H) * 100)}%`);
	await page.getByRole('button', { name: /Back to the map/ }).click();
	await page.waitForTimeout(1500);
	check('Back to the map closes the drawer', (await openDrawers(page)) === 0);

	await openFromList();
	check('reopened, the drawer is at about 95% again', Math.abs((H - (await drawerTop(page))) / H - 0.95) < 0.03, `${Math.round(((H - (await drawerTop(page))) / H) * 100)}%`);
	check('no page errors in the normal flow', errors.length === 0, errors.slice(0, 3).join(' | '));
	await page.close();
}

/* ------------------------- desktop: the story dialog ------------------------- */
{
	const dctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
	const page = await dctx.newPage();
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
	page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
	await page.goto(BASE + '/map?sample', { waitUntil: 'domcontentloaded', timeout: 90000 });
	await page.waitForSelector('[data-testid=map-loading]', { state: 'detached', timeout: 30000 });
	await page.goto(BASE + '/district/gulu?sample', { waitUntil: 'domcontentloaded' });
	const card = page.locator('[data-sidebar=content] button[aria-haspopup=dialog]').first();
	await card.waitFor({ timeout: 15000 });
	await page.waitForTimeout(800);
	const dialogs = () => page.locator('[role=dialog][data-state=open]').count();
	await card.click();
	await page.waitForTimeout(800);
	check('desktop: a story opens in a dialog', (await dialogs()) === 1);
	check('desktop: opening a story keeps the URL', new URL(page.url()).pathname === '/district/gulu', page.url());
	await back(page);
	check('desktop: Back closes the dialog', (await dialogs()) === 0);
	check('desktop: and stays on the case file', new URL(page.url()).pathname === '/district/gulu', page.url());
	check('desktop: focus returns to the story preview', await page.evaluate(() => document.activeElement?.getAttribute('aria-haspopup') === 'dialog'));
	await card.click();
	await page.waitForTimeout(800);
	await page.keyboard.press('Escape');
	await page.waitForTimeout(800);
	check('desktop: Esc closes the dialog', (await dialogs()) === 0);
	await back(page);
	check('desktop: after Esc, Back leaves the case file', new URL(page.url()).pathname === '/map', page.url());
	check('desktop: no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
	await dctx.close();
}

await browser.close();
console.log(failed ? `\n${failed} check(s) failed.` : '\nAll checks passed.');
process.exit(failed ? 1 : 0);
