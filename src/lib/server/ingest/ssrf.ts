import dns from 'node:dns';
import net from 'node:net';

/** Expand an IPv6 address to 8 numeric 16-bit groups, or null if it is not valid. */
function ipv6Groups(ip: string): number[] | null {
	if (net.isIP(ip) !== 6) return null;
	let addr = ip.split('%')[0];

	// Embedded dotted IPv4 tail (::ffff:1.2.3.4) -> two hex groups
	const tail = addr.match(/(\d+\.\d+\.\d+\.\d+)$/);
	if (tail) {
		const p = tail[1].split('.').map(Number);
		const hi = ((p[0] << 8) | p[1]).toString(16);
		const lo = ((p[2] << 8) | p[3]).toString(16);
		addr = addr.slice(0, -tail[1].length) + `${hi}:${lo}`;
	}

	const [head, rest] = addr.split('::');
	const h = head ? head.split(':') : [];
	const r = rest !== undefined ? (rest ? rest.split(':') : []) : [];
	const missing = 8 - h.length - r.length;
	if (rest === undefined ? h.length !== 8 : missing < 0) return null;
	const groups = rest === undefined ? h : [...h, ...Array(missing).fill('0'), ...r];
	const nums = groups.map((g) => parseInt(g, 16));
	return nums.length === 8 && nums.every((n) => Number.isInteger(n) && n >= 0 && n <= 0xffff)
		? nums
		: null;
}

function isPrivateIPv4(parts: number[]): boolean {
	const [a, b, c] = parts;
	return (
		a === 0 ||
		a === 10 ||
		a === 127 ||
		(a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
		(a === 169 && b === 254) || // link-local, cloud metadata
		(a === 172 && b >= 16 && b <= 31) ||
		(a === 192 && b === 0 && c === 0) ||
		(a === 192 && b === 168) ||
		(a === 198 && (b === 18 || b === 19)) ||
		a >= 224 // multicast, reserved, broadcast
	);
}

/** True for any address that is not a normal public unicast address. */
export function isPrivateIp(ip: string): boolean {
	const kind = net.isIP(ip);
	if (kind === 4) return isPrivateIPv4(ip.split('.').map(Number));
	if (kind === 6) {
		const g = ipv6Groups(ip);
		if (!g) return true; // unparseable: refuse
		const embedded = (hi: number, lo: number) => [hi >> 8, hi & 255, lo >> 8, lo & 255];
		if (g.every((x) => x === 0)) return true; // ::
		if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true; // ::1
		if ((g[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
		if ((g[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
		if ((g[0] & 0xff00) === 0xff00) return true; // ff00::/8 multicast
		if (g[0] === 0x2001 && g[1] === 0x0db8) return true; // documentation
		// IPv4-mapped ::ffff:a.b.c.d and IPv4-compatible ::a.b.c.d
		if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) {
			return isPrivateIPv4(embedded(g[6], g[7]));
		}
		// NAT64 64:ff9b::/96 and 6to4 2002::/16 carry an IPv4 address
		if (g[0] === 0x64 && g[1] === 0xff9b) return isPrivateIPv4(embedded(g[6], g[7]));
		if (g[0] === 0x2002) return isPrivateIPv4(embedded(g[1], g[2]));
		return false;
	}
	return true; // not an IP at all
}

const BLOCKED_HOST_SUFFIXES = ['.localhost', '.local', '.internal', '.lan', '.home', '.corp'];

export class BlockedUrlError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'BlockedUrlError';
	}
}

/**
 * Static checks on a URL before any network access. Throws BlockedUrlError.
 * Names that look public are still re-checked at connect time (see safeLookup).
 */
export function assertUrlAllowed(url: URL, opts: { allowPrivateNetwork?: boolean } = {}): void {
	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		throw new BlockedUrlError('Only http and https links are allowed.');
	}
	if (url.username || url.password) {
		throw new BlockedUrlError('Links with embedded credentials are not allowed.');
	}
	if (opts.allowPrivateNetwork) return;

	const port = url.port;
	if (port && port !== '80' && port !== '443') {
		throw new BlockedUrlError('Only the standard web ports are allowed.');
	}

	// WHATWG URL already normalises decimal/hex/octal IPv4 forms to dotted quads.
	const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
	if (host === 'localhost' || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))) {
		throw new BlockedUrlError('That address is not a public website.');
	}
	if (net.isIP(host) && isPrivateIp(host)) {
		throw new BlockedUrlError('That address is not a public website.');
	}
	if (!host.includes('.') && !net.isIP(host)) {
		throw new BlockedUrlError('That address is not a public website.');
	}
}

type LookupCb = (
	err: NodeJS.ErrnoException | null,
	address: string | dns.LookupAddress[],
	family?: number
) => void;

/**
 * DNS lookup used for the actual connection. Checking here, rather than in a
 * separate earlier resolve, closes the DNS-rebinding gap: the address we vet is
 * the address we connect to.
 */
export function safeLookup(
	hostname: string,
	options: dns.LookupOptions,
	cb: LookupCb
): void {
	dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
		if (err) return cb(err, [] as dns.LookupAddress[]);
		const list = addresses as dns.LookupAddress[];
		const bad = list.find((a) => isPrivateIp(a.address));
		if (bad || list.length === 0) {
			const e = new Error('Blocked: address is not public') as NodeJS.ErrnoException;
			e.code = 'EBLOCKED';
			return cb(e, [] as dns.LookupAddress[]);
		}
		if (options.all) return cb(null, list);
		cb(null, list[0].address, list[0].family);
	});
}
