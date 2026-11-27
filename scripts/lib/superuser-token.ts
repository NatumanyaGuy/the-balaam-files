/** Prints a superuser token for POCKETBASE_URL to stdout, for piping into `pockethost link --token-stdin`. */
import { readEnv, signIn } from './pb-admin.ts';

const env = readEnv();
const a = await signIn(process.argv[2] ?? env.POCKETBASE_URL, env.PB_SUPERUSER_EMAIL, env.PB_SUPERUSER_PASSWORD);
process.stdout.write(a.token);
