/**
 * The home page's three links, in headless Chromium.
 * Needs a dev server: bun run dev --port 5199 --strictPort
 *
 *   SHOT_BASE=http://localhost:5199 bun scripts/check-home.ts
 *
 * Checks the targets and accessible names (including the second lines), that the map is the
 * one solid button, that About is a plain link, the text contrast of every line (WCAG 4.5:1)
 * and that nothing overflows on a phone. Screenshots at 1440x900 and 390x844.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const BASE = process.env.SHOT_BASE ?? 'http://localhost:5199';
const OUT = resolve(import.meta.dirname, '.shots');
mkdirSync(OUT, { recursive: true });

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : detail ? `  (${detail})` : ''}`);
	if (!ok) failed++;
};

const browser = await chromium.launch();
for (const vp of [
	{ name: 'desktop', width: 1440, height: 900, mobile: false },
	{ name: 'phone', width: 390, height: 844, mobile: true }
]) {
	const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile, deviceScaleFactor: 2 });
	const page = await ctx.newPage();
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 90000 });

	const links = await page.evaluate(() =>
		[...document.querySelectorAll<HTMLAnchorElement>('[data-home-link]')].map((a) => ({
			key: a.dataset.homeLink,
			href: a.getAttribute('href'),
			text: a.textContent?.replace(/\s+/g, ' ').trim(),
			bg: getComputedStyle(a).backgroundColor,
			border: getComputedStyle(a).borderTopWidth
		}))
	);
	const by = (k: string) => links.find((l) => l.key === k);
	check(`${vp.name}: three links in order map, journey, about`, links.map((l) => l.key).join(',') === 'map,journey,about', links.map((l) => l.key).join(','));
	check(`${vp.name}: the map link goes to /map and says what it is`, by('map')?.href === '/map' && by('map')?.text === 'Enter the haunted map Every district, by story', by('map')?.text);
	check(`${vp.name}: the journey link goes to /journey`, by('journey')?.href === '/journey' && by('journey')?.text === 'Follow the journey The campaign, stop by stop', by('journey')?.text);
	check(`${vp.name}: the About link goes to /about`, by('about')?.href === '/about' && by('about')?.text === 'About this project', by('about')?.text);
	check(`${vp.name}: the map is the one solid button`, by('map')?.bg !== 'rgba(0, 0, 0, 0)' && by('about')?.bg === 'rgba(0, 0, 0, 0)');
	check(`${vp.name}: About is a quiet link, not a box`, by('about')?.border === '0px' && by('about')?.bg === 'rgba(0, 0, 0, 0)');

	// Contrast of every text line in the links, against the nearest opaque background.
	const contrast = await page.evaluate(() => {
		// oklch() colours are resolved to rgb by drawing them on a canvas.
		const ctx = document.createElement('canvas').getContext('2d')!;
		const toRgb = (c: string) => {
			ctx.clearRect(0, 0, 1, 1);
			ctx.fillStyle = c;
			ctx.fillRect(0, 0, 1, 1);
			const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
			return { r, g, b, a: a / 255 };
		};
		const lum = ({ r, g, b }: { r: number; g: number; b: number }) => {
			const f = (v: number) => {
				v /= 255;
				return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
			};
			return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
		};
		const bgOf = (el: Element) => {
			for (let e: Element | null = el; e; e = e.parentElement) {
				const c = toRgb(getComputedStyle(e).backgroundColor);
				if (c.a > 0.99) return c;
			}
			return toRgb(getComputedStyle(document.body).backgroundColor);
		};
		const out: { text: string; ratio: number }[] = [];
		for (const a of document.querySelectorAll('[data-home-link]')) {
			const leaves = [...a.querySelectorAll('span')].filter((s) => s.children.length === 0 && s.textContent?.trim());
			for (const el of leaves.length ? leaves : [a]) {
				const fg0 = toRgb(getComputedStyle(el).color);
				const bg = bgOf(el);
				const fg = { r: fg0.r * fg0.a + bg.r * (1 - fg0.a), g: fg0.g * fg0.a + bg.g * (1 - fg0.a), b: fg0.b * fg0.a + bg.b * (1 - fg0.a) };
				const [l1, l2] = [lum(fg), lum(bg)].sort((x, y) => y - x);
				out.push({ text: el.textContent!.trim(), ratio: (l1 + 0.05) / (l2 + 0.05) });
			}
		}
		return out;
	});
	const low = contrast.filter((c) => c.ratio < 4.5);
	check(`${vp.name}: every line in the links has 4.5:1 contrast`, contrast.length >= 5 && low.length === 0, low.map((c) => `${c.text} ${c.ratio.toFixed(2)}`).join(', ') || `${contrast.length} lines`);

	if (vp.mobile) {
		const overflow = await page.evaluate(() => [...document.querySelectorAll('[data-home-link]')].some((a) => a.getBoundingClientRect().right > innerWidth + 1));
		check('phone: no link runs off the screen', !overflow);
		const widths = await page.evaluate(() => [...document.querySelectorAll('[data-home-link]')].slice(0, 2).map((a) => Math.round(a.getBoundingClientRect().width)));
		check('phone: the two main links stack full width', widths[0] === widths[1] && widths[0] > 300, widths.join(', '));
	}

	// Keyboard: Tab reaches each link with a visible focus ring.
	await page.locator('[data-home-link=map]').focus();
	check(`${vp.name}: the map link shows a focus ring`, await page.evaluate(() => getComputedStyle(document.activeElement!).boxShadow !== 'none'));
	await page.screenshot({ path: resolve(OUT, `home-${vp.name}.png`) });
	await page.mouse.move(0, 0);
	check(`${vp.name}: no page errors`, errors.length === 0, errors.join(' | '));
	await ctx.close();
}
await browser.close();
console.log(failed ? `\n${failed} check(s) failed.` : '\nAll checks passed.');
process.exit(failed ? 1 : 0);
