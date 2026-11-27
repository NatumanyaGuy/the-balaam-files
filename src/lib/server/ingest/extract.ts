import { Readability } from '@mozilla/readability';
import { parseHTML } from 'linkedom';
import { createHash } from 'node:crypto';
import { canonicalizeUrl } from './url.ts';

export interface ExtractedArticle {
	title: string;
	outlet: string;
	publishedAt: string | null; // ISO 8601
	canonicalUrl: string;
	text: string;
	wordCount: number;
	textHash: string;
	/** The page's feature image URL (og:image and similar), or null. A link only; never downloaded. */
	image: string | null;
}

export const MAX_IMAGE_URL = 2000;

/** An absolute http(s) image URL resolved against the page, or null. */
export function safeImageUrl(raw: string | null | undefined, pageUrl: string): string | null {
	const value = raw?.trim();
	if (!value) return null;
	let u: URL;
	try {
		u = new URL(value, pageUrl);
	} catch {
		return null;
	}
	if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
	const out = u.toString();
	return out.length <= MAX_IMAGE_URL ? out : null;
}

function featureImage(doc: Doc, pageUrl: string): string | null {
	const candidates = [
		metaContent(doc, ['meta[property="og:image"]']),
		metaContent(doc, ['meta[property="og:image:secure_url"]']),
		metaContent(doc, ['meta[name="twitter:image"]', 'meta[property="twitter:image"]']),
		metaContent(doc, ['meta[name="twitter:image:src"]']),
		doc.querySelector('link[rel="image_src"]')?.getAttribute('href') ?? null
	];
	for (const c of candidates) {
		const url = safeImageUrl(c, pageUrl);
		if (url) return url;
	}
	return null;
}

const KNOWN_OUTLETS: Record<string, string> = {
	'monitor.co.ug': 'Daily Monitor',
	'nilepost.co.ug': 'Nile Post',
	'newvision.co.ug': 'New Vision',
	'independent.co.ug': 'The Independent',
	'chimpreports.com': 'ChimpReports',
	'observer.ug': 'The Observer',
	'pmldaily.com': 'PML Daily',
	'ugandaradionetwork.net': 'Uganda Radio Network',
	'parliament.go.ug': 'Parliament of Uganda',
	'molg.go.ug': 'Ministry of Local Government'
};

export function countWords(text: string): number {
	const t = text.trim();
	return t ? t.split(/\s+/).length : 0;
}

export function normaliseText(text: string): string {
	return text
		.replace(/\r\n?/g, '\n')
		.replace(/[ \t\u00a0]+/g, ' ')
		.replace(/ *\n */g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}

export function hashText(text: string): string {
	return createHash('sha256')
		.update(text.toLowerCase().replace(/\s+/g, ' ').trim())
		.digest('hex')
		.slice(0, 32);
}

export function outletFromHost(hostname: string): string {
	const host = hostname.replace(/^www\./, '').toLowerCase();
	for (const [domain, name] of Object.entries(KNOWN_OUTLETS)) {
		if (host === domain || host.endsWith(`.${domain}`)) return name;
	}
	return host;
}

function toIso(value: unknown): string | null {
	if (typeof value !== 'string' || !value.trim()) return null;
	const d = new Date(value);
	return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

type Doc = ReturnType<typeof parseHTML>['document'];

function metaContent(doc: Doc, selectors: string[]): string | null {
	for (const s of selectors) {
		const v = doc.querySelector(s)?.getAttribute('content')?.trim();
		if (v) return v;
	}
	return null;
}

function jsonLdPublished(doc: Doc): string | null {
	for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
		try {
			const data = JSON.parse(script.textContent ?? '');
			const nodes: unknown[] = Array.isArray(data) ? data : [data, ...(data?.['@graph'] ?? [])];
			for (const n of nodes) {
				const iso = toIso((n as { datePublished?: unknown } | null)?.datePublished);
				if (iso) return iso;
			}
		} catch {
			/* malformed JSON-LD is common; ignore */
		}
	}
	return null;
}

/** Extract readable text and metadata from article HTML. Pure: no network. */
export function extractArticle(html: string, pageUrl: string): ExtractedArticle {
	const meta = parseHTML(html).document;
	const reader = parseHTML(html).document; // Readability mutates its document

	let readable: { title?: string | null; textContent?: string | null } | null = null;
	try {
		readable = new Readability(reader as unknown as Document).parse();
	} catch {
		readable = null;
	}

	const text = normaliseText(readable?.textContent ?? '');
	const title =
		metaContent(meta, ['meta[property="og:title"]', 'meta[name="twitter:title"]']) ??
		(readable?.title?.trim() || null) ??
		meta.querySelector('title')?.textContent?.trim() ??
		'';

	const host = new URL(pageUrl).hostname;
	const outlet =
		metaContent(meta, ['meta[property="og:site_name"]', 'meta[name="application-name"]']) ??
		outletFromHost(host);

	const publishedAt =
		toIso(
			metaContent(meta, [
				'meta[property="article:published_time"]',
				'meta[name="article:published_time"]',
				'meta[itemprop="datePublished"]',
				'meta[name="date"]',
				'meta[name="pubdate"]'
			])
		) ??
		jsonLdPublished(meta) ??
		toIso(meta.querySelector('time[datetime]')?.getAttribute('datetime'));

	const canonicalHref =
		meta.querySelector('link[rel="canonical"]')?.getAttribute('href') ??
		metaContent(meta, ['meta[property="og:url"]']);
	let canonicalUrl = canonicalizeUrl(pageUrl) ?? pageUrl;
	if (canonicalHref) {
		try {
			canonicalUrl = canonicalizeUrl(new URL(canonicalHref, pageUrl).toString()) ?? canonicalUrl;
		} catch {
			/* keep the page URL */
		}
	}

	return {
		title: title.replace(/\s+/g, ' ').trim(),
		outlet: outlet.trim(),
		publishedAt,
		canonicalUrl,
		text,
		wordCount: countWords(text),
		textHash: hashText(text),
		image: featureImage(meta, pageUrl)
	};
}

/** Build an article record from text the admin pasted (paywall fallback). */
export function articleFromPaste(input: {
	url: string;
	text: string;
	title?: string;
	outlet?: string;
	publishedAt?: string;
}): ExtractedArticle {
	const text = normaliseText(input.text);
	const canonicalUrl = canonicalizeUrl(input.url) ?? input.url;
	return {
		title: (input.title ?? '').trim() || firstLine(text),
		outlet: (input.outlet ?? '').trim() || outletFromHost(new URL(canonicalUrl).hostname),
		publishedAt: toIso(input.publishedAt),
		canonicalUrl,
		text,
		wordCount: countWords(text),
		textHash: hashText(text),
		image: null
	};
}

function firstLine(text: string): string {
	const line = text.split('\n').find((l) => l.trim()) ?? '';
	return line.length > 160 ? `${line.slice(0, 157)}...` : line;
}
