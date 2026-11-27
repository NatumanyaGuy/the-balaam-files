import PocketBase from 'pocketbase';
import { POCKETBASE_URL } from '$app/env/private';

/** A fresh PocketBase client per request, so auth state never leaks between users. */
export function createPb(): PocketBase {
	const pb = new PocketBase(POCKETBASE_URL);
	pb.autoCancellation(false);
	return pb;
}
