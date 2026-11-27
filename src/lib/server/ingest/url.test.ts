import { describe, expect, it } from 'vitest';
import { canonicalizeUrl } from './url.ts';

describe('canonicalizeUrl', () => {
	it('strips tracking, fragments and trailing slashes', () => {
		expect(canonicalizeUrl('HTTPS://WWW.Example.com/a/b/?utm_source=x&id=2&fbclid=z#top')).toBe(
			'https://www.example.com/a/b?id=2'
		);
	});
	it('sorts remaining query parameters and drops default ports', () => {
		expect(canonicalizeUrl('https://example.com:443/p?b=2&a=1')).toBe('https://example.com/p?a=1&b=2');
	});
	it('keeps the root path', () => {
		expect(canonicalizeUrl('https://example.com/')).toBe('https://example.com/');
	});
	it('rejects non-http input', () => {
		expect(canonicalizeUrl('javascript:alert(1)')).toBeNull();
		expect(canonicalizeUrl('not a url')).toBeNull();
		expect(canonicalizeUrl('ftp://example.com')).toBeNull();
	});
	it('makes tracking variants equal', () => {
		expect(canonicalizeUrl('https://x.ug/a?utm_medium=1')).toBe(canonicalizeUrl('https://x.ug/a/'));
	});
});
