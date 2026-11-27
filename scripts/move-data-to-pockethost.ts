/**
 * Moves the local PocketBase data to the PocketHost instance with PocketBase's own backups:
 * create a backup on the local instance, download it, check its layout, upload it to the
 * remote and restore it there, then compare record counts per collection.
 *
 *   bun scripts/move-data-to-pockethost.ts          # dry run: backup, download, check, summary
 *   bun scripts/move-data-to-pockethost.ts --yes    # also upload and restore (REPLACES the remote's data)
 *
 * Local: LOCAL_PB_URL or http://127.0.0.1:8090. Remote: POCKETBASE_URL. Superuser login from
 * app/.env (REMOTE_PB_EMAIL / REMOTE_PB_PASSWORD override it for the remote). A restore also
 * replaces the remote's superusers with the local ones. No credentials are printed.
 */
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { compare, counts, readEnv, signIn, type Admin } from './lib/pb-admin.ts';

const env = readEnv();
const yes = process.argv.includes('--yes');
const localUrl = env.LOCAL_PB_URL ?? 'http://127.0.0.1:8090';
const remoteUrl = env.POCKETBASE_URL;
const email = env.PB_SUPERUSER_EMAIL;
const password = env.PB_SUPERUSER_PASSWORD;
if (!remoteUrl || !email || !password) throw new Error('POCKETBASE_URL and the superuser login must be set in app/.env');

const OUT = resolve(import.meta.dirname, '../../pb/deploy-backups');
mkdirSync(OUT, { recursive: true });

/** File names in a zip, read from its central directory. */
function zipEntries(buf: Buffer): string[] {
	let eocd = -1;
	for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
		if (buf.readUInt32LE(i) === 0x06054b50) {
			eocd = i;
			break;
		}
	}
	if (eocd === -1) throw new Error('not a zip file');
	const count = buf.readUInt16LE(eocd + 10);
	let p = buf.readUInt32LE(eocd + 16);
	const names: string[] = [];
	for (let n = 0; n < count; n++) {
		if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad zip central directory');
		const nameLen = buf.readUInt16LE(p + 28);
		const extra = buf.readUInt16LE(p + 30);
		const comment = buf.readUInt16LE(p + 32);
		names.push(buf.toString('utf8', p + 46, p + 46 + nameLen));
		p += 46 + nameLen + extra + comment;
	}
	return names;
}

async function backupFile(a: Admin, key: string): Promise<Buffer> {
	const { token } = (await (await a.send('POST', '/api/files/token')).json()) as { token: string };
	const r = await fetch(`${a.base}/api/backups/${encodeURIComponent(key)}?token=${encodeURIComponent(token)}`);
	if (!r.ok) throw new Error(`download ${key}: HTTP ${r.status}`);
	return Buffer.from(await r.arrayBuffer());
}

async function waitHealthy(base: string, ms: number) {
	const until = Date.now() + ms;
	// The restore restarts the instance: wait for it to go away, then come back.
	await new Promise((r) => setTimeout(r, 4000));
	while (Date.now() < until) {
		try {
			const r = await fetch(`${base}/api/health`);
			if (r.ok) return;
		} catch {
			// restarting
		}
		await new Promise((r) => setTimeout(r, 2000));
	}
	throw new Error(`${base} did not come back within ${ms / 1000}s`);
}

// 1. A fresh backup on the local instance, made by PocketBase (correct layout: data.db at the root).
const local = await signIn(localUrl, email, password);
const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
const name = `balaam_${stamp}.zip`;
const created = await local.send('POST', '/api/backups', { name });
if (!created.ok) throw new Error(`local backup failed: HTTP ${created.status} ${await created.text()}`);
console.log(`local: created backup ${name}`);

// 2. Download and check it.
const buf = await backupFile(local, name);
const file = resolve(OUT, name);
writeFileSync(file, buf);
const entries = zipEntries(buf);
const atRoot = entries.includes('data.db') && entries.includes('auxiliary.db');
console.log(`downloaded ${file} (${(statSync(file).size / 1024).toFixed(0)} KB, ${entries.length} entries; data.db at the root: ${atRoot})`);
if (!atRoot) throw new Error('the backup does not have data.db at its root; not restoring');

// 3. What will be replaced.
const localCounts = await counts(local);
const remote = await signIn(remoteUrl, env.REMOTE_PB_EMAIL ?? email, env.REMOTE_PB_PASSWORD ?? password);
const before = compare(localCounts, await counts(remote));
console.log('\nBefore the restore:\n' + before.lines.join('\n'));
if (!yes) {
	console.log('\nDry run. Run again with --yes to upload and restore on the remote (this REPLACES all its data and superusers).');
	process.exit(0);
}

// 4. Upload and restore.
const form = new FormData();
form.append('file', new Blob([readFileSync(file)], { type: 'application/zip' }), name);
const up = await remote.send('POST', '/api/backups/upload', form);
if (!up.ok) throw new Error(`upload failed: HTTP ${up.status} ${await up.text()}`);
console.log(`\nremote: uploaded ${name}`);
const restore = await remote.send('POST', `/api/backups/${encodeURIComponent(name)}/restore`);
if (!restore.ok) throw new Error(`restore failed: HTTP ${restore.status} ${await restore.text()}`);
console.log('remote: restore started; waiting for the instance to restart');
await waitHealthy(remote.base, 180_000);

// 5. Compare. After a restore the remote's superusers are the local ones.
const after = await signIn(remoteUrl, email, password);
const result = compare(localCounts, await counts(after));
console.log('\nAfter the restore:\n' + result.lines.join('\n'));
console.log(result.same ? '\nRecord counts match.' : '\nRecord counts DIFFER.');
process.exit(result.same ? 0 : 1);
