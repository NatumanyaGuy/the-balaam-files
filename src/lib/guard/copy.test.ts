import { describe, expect, it } from 'vitest';
import { extractCopy, scanCopy } from './copy.ts';

describe('extractCopy', () => {
	it('keeps visible text and reader-facing attributes, drops code', () => {
		const src = `<script lang="ts">\n\tconst thief = 'x';\n</script>\n<style>.criminal { color: red }</style>\n<h1 title="A title">Hello {thief}</h1>\n<img alt="A portrait" src="/a.jpg" />`;
		const text = extractCopy(src).map((c) => c.text).join('|');
		expect(text).toContain('A title');
		expect(text).toContain('A portrait');
		expect(text).toContain('Hello');
		expect(text).not.toContain('const thief');
		expect(text).not.toContain('criminal');
	});

	it('reports the right line numbers', () => {
		const src = `<script>\nlet a = 1;\n</script>\n\n<p>one</p>\n<p>two</p>`;
		expect(extractCopy(src).map((c) => [c.line, c.text])).toEqual([
			[5, 'one'],
			[6, 'two']
		]);
	});
});

describe('scanCopy', () => {
	it('flags verdict wording in markup', () => {
		const issues = scanCopy('<p>The officer is a thief.</p>');
		expect(issues).toHaveLength(1);
		expect(issues[0]).toMatchObject({ line: 1, word: 'thief' });
	});

	it('flags guilt words in alt text', () => {
		expect(scanCopy('<img alt="A convicted criminal" />').map((i) => i.word)).toContain('criminal');
	});

	it('flags an unattributed conviction but allows an attributed one', () => {
		expect(scanCopy('<p>He was convicted.</p>').map((i) => i.word)).toContain('convicted');
		expect(scanCopy('<p>A conviction was reported by the outlet.</p>')).toEqual([]);
	});

	it('does not flag the campaign name or code', () => {
		expect(scanCopy('<p>The Expose the Corrupt campaign visited Busia.</p>')).toEqual([]);
		expect(scanCopy("<script>const corrupt = true;</script><p>{corrupt ? 'a' : 'b'}</p>")).toEqual([]);
	});

	it('allows soft words (they are only warnings)', () => {
		expect(scanCopy('<p>Alleged theft was reported.</p>')).toEqual([]);
	});

	it('passes neutral copy', () => {
		expect(scanCopy('<p>Allegations appear as ghosts. Haunted means no outcome has been reported.</p>')).toEqual([]);
	});
});
