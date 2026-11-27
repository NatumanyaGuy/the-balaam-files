import { describe, expect, it } from 'vitest';
import { articleFromPaste, extractArticle, outletFromHost } from './extract.ts';

const BODY = Array.from(
	{ length: 6 },
	(_, i) =>
		`<p>Paragraph ${i + 1}. The district council met on Tuesday to discuss the payroll review, and officials said the list of staff was being verified against the records held at the ministry offices.</p>`
).join('\n');

const page = (head: string) => `<!doctype html><html><head>${head}</head><body>
<nav><a href="/">Home</a> <a href="/news">News</a></nav>
<article><h1>Payroll review begins</h1>${BODY}</article>
<footer>Copyright</footer></body></html>`;

describe('extractArticle', () => {
	it('reads OpenGraph metadata and the article body', () => {
		const html = page(`
			<title>Payroll review begins | Daily Monitor</title>
			<meta property="og:title" content="Payroll review begins">
			<meta property="og:site_name" content="Daily Monitor">
			<meta property="article:published_time" content="2026-06-03T08:30:00+03:00">
			<link rel="canonical" href="https://www.monitor.co.ug/story-1?utm_source=x">`);
		const a = extractArticle(html, 'https://www.monitor.co.ug/story-1/');
		expect(a.title).toBe('Payroll review begins');
		expect(a.outlet).toBe('Daily Monitor');
		expect(a.publishedAt).toBe('2026-06-03T05:30:00.000Z');
		expect(a.canonicalUrl).toBe('https://www.monitor.co.ug/story-1');
		expect(a.wordCount).toBeGreaterThan(100);
		expect(a.text).toContain('payroll review');
		expect(a.text).not.toContain('Copyright');
		expect(a.textHash).toMatch(/^[0-9a-f]{32}$/);
	});

	it('falls back to JSON-LD dates and known outlet names', () => {
		const html = page(`
			<title>Payroll review begins</title>
			<script type="application/ld+json">{"@graph":[{"@type":"NewsArticle","datePublished":"2026-07-01T10:00:00Z"}]}</script>`);
		const a = extractArticle(html, 'https://nilepost.co.ug/news/1');
		expect(a.publishedAt).toBe('2026-07-01T10:00:00.000Z');
		expect(a.outlet).toBe('Nile Post');
	});

	it('survives malformed JSON-LD and missing metadata', () => {
		const html = page(`<title>T</title><script type="application/ld+json">{oops</script>`);
		const a = extractArticle(html, 'https://example.org/a');
		expect(a.publishedAt).toBeNull();
		expect(a.outlet).toBe('example.org');
	});

	it('returns few words for a page with no article body (paywall-like)', () => {
		const html = '<html><head><title>Subscribe</title></head><body><p>Subscribe to read.</p></body></html>';
		expect(extractArticle(html, 'https://example.org/p').wordCount).toBeLessThan(20);
	});
});

describe('articleFromPaste', () => {
	it('uses given metadata and canonicalises the link', () => {
		const a = articleFromPaste({
			url: 'https://www.newvision.co.ug/x/?utm_campaign=1',
			text: 'Headline line\n\n\n\nBody   text here.',
			outlet: 'New Vision',
			publishedAt: '2026-06-10'
		});
		expect(a.canonicalUrl).toBe('https://www.newvision.co.ug/x');
		expect(a.title).toBe('Headline line');
		expect(a.text).toBe('Headline line\n\nBody text here.');
		expect(a.publishedAt).toBe('2026-06-10T00:00:00.000Z');
		expect(a.wordCount).toBe(5);
	});
	it('ignores an invalid date', () => {
		expect(articleFromPaste({ url: 'https://a.ug/x', text: 't', publishedAt: 'yesterday-ish' }).publishedAt).toBeNull();
	});
});

describe('outletFromHost', () => {
	it('maps known Ugandan outlets and strips www', () => {
		expect(outletFromHost('www.monitor.co.ug')).toBe('Daily Monitor');
		expect(outletFromHost('unknown.example.com')).toBe('unknown.example.com');
	});
});

describe('feature image', () => {
	const URL_ = 'https://www.monitor.co.ug/news/story-1';
	it('prefers og:image, then the secure URL, then twitter:image, then image_src', () => {
		const all = `<meta property="og:image" content="https://cdn.example.org/og.jpg">
			<meta property="og:image:secure_url" content="https://cdn.example.org/secure.jpg">
			<meta name="twitter:image" content="https://cdn.example.org/tw.jpg">
			<link rel="image_src" href="https://cdn.example.org/src.jpg">`;
		expect(extractArticle(page(all), URL_).image).toBe('https://cdn.example.org/og.jpg');
		expect(extractArticle(page(all.replace(/<meta property="og:image" [^>]*>/, '')), URL_).image).toBe('https://cdn.example.org/secure.jpg');
		expect(extractArticle(page('<meta name="twitter:image:src" content="https://cdn.example.org/tws.jpg">'), URL_).image).toBe('https://cdn.example.org/tws.jpg');
		expect(extractArticle(page('<link rel="image_src" href="https://cdn.example.org/src.jpg">'), URL_).image).toBe('https://cdn.example.org/src.jpg');
	});
	it('resolves a relative image against the page', () => {
		expect(extractArticle(page('<meta property="og:image" content="/img/a b.jpg">'), URL_).image).toBe('https://www.monitor.co.ug/img/a%20b.jpg');
	});
	it('rejects javascript:, data: and over-long URLs, falling through to the next candidate', () => {
		expect(extractArticle(page('<meta property="og:image" content="javascript:alert(1)">'), URL_).image).toBeNull();
		expect(extractArticle(page('<meta property="og:image" content="data:image/png;base64,AAAA">'), URL_).image).toBeNull();
		const long = `https://cdn.example.org/${'x'.repeat(2100)}.jpg`;
		expect(extractArticle(page(`<meta property="og:image" content="${long}"><meta name="twitter:image" content="https://cdn.example.org/ok.jpg">`), URL_).image).toBe('https://cdn.example.org/ok.jpg');
	});
	it('is null when the page has none, and for pasted text', () => {
		expect(extractArticle(page('<title>No image</title>'), URL_).image).toBeNull();
		expect(articleFromPaste({ url: URL_, text: 'Some text here.' }).image).toBeNull();
	});
});
