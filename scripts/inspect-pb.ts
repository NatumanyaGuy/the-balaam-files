/**
 * Read-only look at a PocketBase data directory: which collections exist, how
 * many rows each has, and which migrations have been applied. It opens
 * data.db with SQLite in READ-ONLY mode and never starts PocketBase, so no
 * migration can run.
 *
 * Point it at a COPY of pb_data, never the live one while PocketBase runs:
 *   bun run inspect:pb ../pb/pb_data_backup_2026-11-24
 */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const dir = process.argv[2];
if (!dir) {
	console.error('Usage: bun run inspect:pb <path to a COPY of pb_data>');
	process.exit(1);
}
const file = join(resolve(dir), 'data.db');
if (!existsSync(file)) {
	console.error(`No data.db in ${resolve(dir)}`);
	process.exit(1);
}

const db = new DatabaseSync(file, { readOnly: true });
try {
	const collections = db
		.prepare(`SELECT name, type FROM _collections WHERE system = 0 OR name = 'users' ORDER BY name`)
		.all() as { name: string; type: string }[];
	console.log(`Collections in ${file}:`);
	for (const c of collections) {
		// Names come from PocketBase's own table, but quote them anyway.
		const n = (db.prepare(`SELECT COUNT(*) AS n FROM "${c.name.replace(/"/g, '""')}"`).get() as { n: number }).n;
		console.log(`  ${c.name.padEnd(16)} ${c.type.padEnd(5)} ${String(n).padStart(6)} rows`);
	}
	const migrations = db.prepare(`SELECT file FROM _migrations ORDER BY applied`).all() as { file: string }[];
	// PocketBase's own migrations are .go; the project's are .js files in pb/pb_migrations.
	const ours = migrations.map((m) => m.file).filter((f) => f.endsWith('.js'));
	console.log(`\nApplied project migrations: ${ours.length ? ours.join(', ') : '(none)'}`);
} finally {
	db.close();
}
