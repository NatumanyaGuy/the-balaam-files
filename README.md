# the-balaam-files

The Balaam Files: a news-story tracker for allegations and announced actions at Uganda's
Ministry of Local Government, drawn from news coverage of the Expose the Corrupt campaign.
One record per news story, tagged by what it reports and linked to districts, on a map of
Uganda and as a stop-by-stop journey through the campaign.

Story counts do not measure how much corruption exists. Tags are not accusations. Everything
here comes from news reports.

## Stack

SvelteKit 3 (Svelte 5), Tailwind CSS 4, MapLibre, PocketBase (hosted on PocketHost), deployed
on Vercel. Package manager: [bun](https://bun.sh).

## Run it locally

```sh
bun install
cp .env.example .env   # then fill in POCKETBASE_URL and the PocketBase superuser login
bun run dev
```

`/map?sample` shows sample data on the dev server, without a PocketBase.

## Checks

```sh
bun run check   # svelte-check
bun run test    # vitest
bun run guard   # wording and seed-data guard
bun run build
```

## License

[MIT](LICENSE)
