import { ClientResponseError } from 'pocketbase';
import { describe, expect, it } from 'vitest';
import { storiesReady } from './stories.ts';

const pbThat = (outcome: 'ok' | number) =>
	({
		collection: () => ({
			getList: async () => {
				if (outcome === 'ok') return { items: [], totalItems: 0 };
				throw new ClientResponseError({ status: outcome, response: { message: 'x' } });
			}
		})
	}) as never;

describe('storiesReady', () => {
	it('is true when the collection answers', async () => {
		expect(await storiesReady(pbThat('ok'))).toBe(true);
	});
	it('is false when PocketBase has no stories collection (404)', async () => {
		expect(await storiesReady(pbThat(404))).toBe(false);
	});
	it('rethrows other errors', async () => {
		await expect(storiesReady(pbThat(500))).rejects.toBeInstanceOf(ClientResponseError);
	});
});
