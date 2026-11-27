/**
 * Preservation checks for the AnchorPop position-visibility fix.
 * Pass on the unfixed code and must keep passing after the fix.
 * **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');
const tooltipPath = 'src/lib/components/district-tooltip.svelte';
const tooltip = read(tooltipPath);
const baseline = JSON.parse(read('scripts/anchorpop-dist-baseline.json')) as {
	excludedText: string;
	hashOfOtherLines: string;
};

describe('district-tooltip.svelte source facts', () => {
	it('detects support with CSS.supports(anchor-name) (3.1)', () => {
		expect(tooltip).toContain("CSS.supports('anchor-name: --a')");
		expect(tooltip).toMatch(/export const tooltipSupported/);
	});

	it('gates on hover and a fine pointer (3.2)', () => {
		expect(tooltip).toContain("matchMedia('(hover: hover) and (pointer: fine)').matches");
	});

	it('moves the anchor with left/top, not transform (3.3)', () => {
		expect(tooltip).toContain('style:left=');
		expect(tooltip).toContain('style:top=');
		expect(tooltip).not.toMatch(/style:transform|transform\s*:/);
	});

	it('keeps placement, pointer-events and --popover-* theming', () => {
		expect(tooltip).toContain("AnchorPopConfig.tooltip_top({ id: 'district-tooltip', offset: 10 })");
		expect(tooltip).toMatch(/:global\(#district-tooltip:popover-open\)\s*{\s*pointer-events:\s*none;/);
		for (const v of [
			'--popover-background',
			'--popover-border-color',
			'--popover-border-radius',
			'--popover-shadow',
			'--popover-backdrop-filter'
		]) {
			expect(tooltip).toContain(v + ':');
		}
	});
});

function walk(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
		const p = resolve(dir, e.name);
		return e.isDirectory() ? walk(p) : [p];
	});
}

const srcFiles = walk(resolve(root, 'src'))
	.filter((f) => /\.(svelte|css)$/.test(f))
	.map((f) => relative(root, f).replaceAll('\\', '/'));
const files = [...srcFiles, 'node_modules/anchorpop/dist/AnchorPop.svelte'];
const DEPRECATED = 'position-visibility: anchors-visible';

describe('anchors-visible stays out of the stylesheets', () => {
	it('scans a non-empty set of files', () => {
		expect(srcFiles.length).toBeGreaterThan(10);
		expect(srcFiles).toContain(tooltipPath);
	});

	it('no src file declares the deprecated value, except the permitted fallback in district-tooltip.svelte', () => {
		fc.assert(
			fc.property(fc.subarray(files, { minLength: 1 }), (picked) => {
				for (const f of picked) {
					if (f === tooltipPath || f.startsWith('node_modules/')) continue;
					expect(read(f), f).not.toContain('anchors-visible');
				}
			})
		);
	});

	it('district-tooltip.svelte only declares it inside a @supports not block (when present)', () => {
		const code = tooltip.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');
		const decls = [...code.matchAll(/position-visibility:\s*anchors-visible/g)];
		if (decls.length === 0) return;
		const m = code.match(/@supports not \(position-visibility: anchor-visible\)\s*{[\s\S]*?}\s*}/);
		expect(m?.[0]).toBeDefined();
		expect([...m![0].matchAll(/anchors-visible/g)].length).toBe(decls.length);
	});
});

describe('AnchorPop 1.0.0 dist is otherwise unchanged (3.5)', () => {
	it('every line except the deprecated declaration (line 548) hashes to the stored baseline', () => {
		const lines = read('node_modules/anchorpop/dist/AnchorPop.svelte').split(/\r?\n/);
		const rest = lines.filter((l) => l.trim() !== baseline.excludedText);
		const hash = createHash('sha256').update(rest.join('\n')).digest('hex');
		expect(hash).toBe(baseline.hashOfOtherLines);
	});
});
