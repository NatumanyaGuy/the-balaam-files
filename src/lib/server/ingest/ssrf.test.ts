import { describe, expect, it } from 'vitest';
import { BlockedUrlError, assertUrlAllowed, isPrivateIp } from './ssrf.ts';

describe('isPrivateIp', () => {
	it.each([
		'0.0.0.0', '10.1.2.3', '127.0.0.1', '127.255.255.254', '169.254.169.254', '172.16.0.1',
		'172.31.255.255', '192.168.1.1', '100.64.0.1', '198.18.0.1', '224.0.0.1', '255.255.255.255',
		'::', '::1', 'fc00::1', 'fd12:3456::1', 'fe80::1', 'ff02::1', '2001:db8::1',
		'::ffff:127.0.0.1', '::ffff:10.0.0.1', '::ffff:7f00:1', '::127.0.0.1',
		'64:ff9b::7f00:1', '2002:7f00:1::1', 'not-an-ip'
	])('blocks %s', (ip) => {
		expect(isPrivateIp(ip)).toBe(true);
	});

	it.each([
		'8.8.8.8', '1.1.1.1', '172.15.0.1', '172.32.0.1', '100.63.255.255', '192.167.1.1',
		'93.184.216.34', '2606:4700:4700::1111', '2a00:1450:4001::200e', '::ffff:8.8.8.8'
	])('allows %s', (ip) => {
		expect(isPrivateIp(ip)).toBe(false);
	});
});

describe('assertUrlAllowed', () => {
	const bad = (u: string) => expect(() => assertUrlAllowed(new URL(u))).toThrow(BlockedUrlError);
	const ok = (u: string) => expect(() => assertUrlAllowed(new URL(u))).not.toThrow();

	it('allows normal public article links', () => {
		ok('https://www.monitor.co.ug/uganda/news/national/some-story-123');
		ok('http://example.com/a');
	});

	it('rejects other schemes', () => {
		bad('file:///etc/passwd');
		bad('ftp://example.com/x');
		bad('gopher://example.com');
	});

	it('rejects loopback, private and metadata addresses, including odd encodings', () => {
		bad('http://localhost/');
		bad('http://foo.localhost/');
		bad('http://127.0.0.1/');
		bad('http://2130706433/'); // decimal 127.0.0.1
		bad('http://0x7f.1/'); // hex shorthand
		bad('http://017700000001/'); // octal
		bad('http://169.254.169.254/latest/meta-data/');
		bad('http://10.0.0.5/');
		bad('http://[::1]/');
		bad('http://[::ffff:127.0.0.1]/');
		bad('http://[fd00::1]/');
	});

	it('rejects internal-looking hostnames and single-label hosts', () => {
		bad('http://printer.local/');
		bad('http://db.internal/');
		bad('http://intranet/');
	});

	it('rejects credentials and unusual ports', () => {
		bad('https://user:pass@example.com/');
		bad('http://example.com:8080/');
		bad('http://example.com:22/');
		ok('https://example.com:443/');
	});

	it('can be relaxed for tests only', () => {
		expect(() => assertUrlAllowed(new URL('http://127.0.0.1:9999/'), { allowPrivateNetwork: true })).not.toThrow();
		expect(() => assertUrlAllowed(new URL('file:///x'), { allowPrivateNetwork: true })).toThrow();
	});
});
