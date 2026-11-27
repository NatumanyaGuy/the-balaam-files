/**
 * A small check that `.kiro` (steering, specs, hooks) is not ignored by git.
 * It understands the common patterns, not all of gitignore: plain names,
 * leading and trailing slashes, `*` globs, and `!` negations. Good enough to
 * catch `.kiro`, `.kiro/`, `/.kiro`, `.kiro/*`, `.*` and `*` style lines.
 */
export function ignoresPath(gitignore: string, path: string): boolean {
	const target = path.replace(/\\/g, '/').replace(/^\.?\//, '').replace(/\/$/, '');
	let ignored = false;
	for (const raw of gitignore.split(/\r?\n/)) {
		const line = raw.trim();
		if (!line || line.startsWith('#')) continue;
		const negate = line.startsWith('!');
		const pattern = (negate ? line.slice(1) : line).replace(/^\//, '').replace(/\/$/, '');
		const re = new RegExp(
			'^' +
				pattern
					.replace(/[.+^${}()|[\]\\]/g, '\\$&')
					.replace(/\*\*/g, '\u0000')
					.replace(/\*/g, '[^/]*')
					.replace(/\u0000/g, '.*')
					.replace(/\?/g, '[^/]') +
				'(/.*)?$'
		);
		const firstSegment = target.split('/')[0];
		const hit = re.test(target) || re.test(firstSegment);
		if (hit) ignored = !negate;
	}
	return ignored;
}
