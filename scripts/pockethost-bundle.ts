/**
 * Copies exactly what PocketHost needs into pb/deploy/: pb_hooks and pb_migrations.
 * Never pb_data, backups or the pocketbase binary. Then, from pb/deploy:
 *   ../../app/tools/pockethost/pockethost.exe deploy
 *   ../../app/tools/pockethost/pockethost.exe restart
 *
 *   bun scripts/pockethost-bundle.ts
 */
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const pb = resolve(import.meta.dirname, '../../pb');
const out = resolve(pb, 'deploy');
mkdirSync(out, { recursive: true });

for (const dir of ['pb_hooks', 'pb_migrations']) {
	const target = resolve(out, dir);
	// Replace the folder so files deleted locally are deleted on the next deploy too.
	if (existsSync(target)) rmSync(target, { recursive: true, force: true });
	mkdirSync(target, { recursive: true });
	const files = readdirSync(resolve(pb, dir)).filter((f) => f.endsWith('.js'));
	for (const f of files) cpSync(resolve(pb, dir, f), resolve(target, f));
	console.log(`${dir}: ${files.join(', ')}`);
}
console.log(`Bundle ready in ${out}`);
