/**
 * Read-only: record counts per collection on the local PocketBase and the remote one.
 *
 *   bun scripts/compare-pb.ts [localUrl] [remoteUrl]
 *
 * Defaults: http://127.0.0.1:8090 and POCKETBASE_URL from app/.env. Both use the superuser
 * login in app/.env (PB_SUPERUSER_EMAIL / PB_SUPERUSER_PASSWORD), or REMOTE_PB_EMAIL /
 * REMOTE_PB_PASSWORD for the remote when they differ. Nothing is written; no credentials are printed.
 */
import { compare, counts, readEnv, signIn } from './lib/pb-admin.ts';

const env = readEnv();
const localUrl = process.argv[2] ?? 'http://127.0.0.1:8090';
const remoteUrl = process.argv[3] ?? env.POCKETBASE_URL;
if (!remoteUrl || !env.PB_SUPERUSER_EMAIL || !env.PB_SUPERUSER_PASSWORD) throw new Error('POCKETBASE_URL and the superuser login must be set in app/.env');

const local = await signIn(localUrl, env.PB_SUPERUSER_EMAIL, env.PB_SUPERUSER_PASSWORD);
console.log(`local  ${local.base}: signed in`);
let remoteCounts: Record<string, number> = {};
try {
	const remote = await signIn(remoteUrl, env.REMOTE_PB_EMAIL ?? env.PB_SUPERUSER_EMAIL, env.REMOTE_PB_PASSWORD ?? env.PB_SUPERUSER_PASSWORD);
	console.log(`remote ${remote.base}: signed in`);
	remoteCounts = await counts(remote);
} catch (e) {
	console.log(`remote: ${(e as Error).message}`);
}
const { lines, same } = compare(await counts(local), remoteCounts);
console.log(lines.join('\n'));
console.log(same ? '\nSame record counts.' : '\nRecord counts differ.');
