<script lang="ts">
	import { EVENT_KIND_LABELS, FRAMING_LABELS, GHOST_KIND_LABELS } from '#lib/ontology/enums.ts';
	import type { ExtractionWire } from '#lib/server/ingest/extraction-schema.ts';

	type Warning = { code: string; path: string; message: string };
	type Candidate = {
		id: string;
		label: string;
		score: number;
		confidence: 'exact' | 'likely' | 'possible';
		reason: string;
		via: string;
		context: string;
	};
	type MatchResult = { query: string; candidates: Candidate[]; ambiguous: boolean };
	type Matches = {
		districts: Record<string, MatchResult | null>;
	};
	let {
		data,
		warnings,
		truncated,
		model,
		matches
	}: {
		data: ExtractionWire;
		warnings: Warning[];
		truncated: boolean;
		model: string;
		matches: Matches | null;
	} = $props();

	const reasonText: Record<string, string> = {
		exact: 'same name',
		alias: 'known spelling',
		fuzzy: 'similar spelling',
		city_in_district: 'city inside this district'
	};

	const districts = $derived(
		[
			...new Set(
				[...data.visits, ...data.findings].map((r) => r.district_name).filter((d): d is string => !!d)
			)
		].sort()
	);
	const total = $derived(data.visits.length + data.findings.length + data.events.length);
</script>

<div class="mt-3 rounded-md border border-dashed p-3 text-sm">
	<p class="text-muted-foreground text-xs">
		AI extraction ({model || 'model unknown'}). Not published. A person must review every record.
	</p>

	{#if !data.relevant}
		<p class="text-stirring mt-2">Marked not relevant: {data.relevance_note}</p>
	{/if}
	<p class="mt-2">{data.article.own_summary}</p>

	{#if truncated}
		<p class="text-stirring mt-2">The article was long. Only the first part was analysed.</p>
	{/if}

	{#if warnings.length}
		<details class="mt-2">
			<summary class="text-stirring cursor-pointer">{warnings.length} automatic correction{warnings.length === 1 ? '' : 's'}</summary>
			<ul class="mt-1 list-disc pl-5">
				{#each warnings as w, i (i)}
					<li><span class="text-muted-foreground">{w.path}:</span> {w.message}</li>
				{/each}
			</ul>
		</details>
	{/if}

	{#if total === 0}
		<p class="text-muted-foreground mt-2">No records extracted.</p>
	{/if}

	{#if data.visits.length}
		<h4 class="text-muted-foreground mt-3 text-xs tracking-wide uppercase">Visits</h4>
		<ul class="mt-1 space-y-2">
			{#each data.visits as x (x.ref)}
				<li>
					<strong>{x.district_name ?? 'District not named'}</strong>
					<span class="text-muted-foreground">{x.date ? `(${x.date})` : ''}</span>
					<br />{x.summary}
				</li>
			{/each}
		</ul>
	{/if}

	{#if data.findings.length}
		<h4 class="text-muted-foreground mt-3 text-xs tracking-wide uppercase">Findings (alleged)</h4>
		<ul class="mt-1 space-y-2">
			{#each data.findings as f (f.ref)}
				<li>
					<strong>{GHOST_KIND_LABELS[f.kind]}</strong>
					<span class="text-muted-foreground">({f.theme ? `${f.theme}, ` : ''}{f.visit_ref ?? 'no visit'}{f.district_name ? `, ${f.district_name}` : ''}{f.amount_ugx ? `, UGX ${f.amount_ugx.toLocaleString('en-UG')}` : ''})</span>
					<br />{f.summary}
					{#if f.accused_roles.length}
						<br /><span class="text-muted-foreground">Concerning (roles): {f.accused_roles.join(', ')}</span>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}

	{#if data.events.length}
		<h4 class="text-muted-foreground mt-3 text-xs tracking-wide uppercase">Events</h4>
		<ul class="mt-1 space-y-2">
			{#each data.events as e (e.ref)}
				<li>
					<strong>{EVENT_KIND_LABELS[e.kind]}</strong>
					<span class="text-muted-foreground">({FRAMING_LABELS[e.framing]}{e.date ? `, ${e.date}` : ''}; on {e.finding_ref ?? ''}{e.finding_ref && e.visit_ref ? ' and ' : ''}{e.visit_ref ?? ''}{e.count !== null ? `; count ${e.count}${e.count_note ? ` (${e.count_note})` : ''}` : ''})</span>
					<br />{e.detail}
					{#if e.excerpt}<blockquote class="text-muted-foreground mt-1 border-l-2 pl-2 italic">“{e.excerpt}”</blockquote>{/if}
				</li>
			{/each}
		</ul>
	{/if}

	{#if districts.length}
		<h4 class="text-muted-foreground mt-3 text-xs tracking-wide uppercase">District matches</h4>
		<ul class="mt-1 space-y-1">
			{#each districts as name (name)}
				<li>
					{name}
					{#if matches}
						{@const r = matches.districts[name]}
						{#if r && r.candidates.length}
							→ <strong>{r.candidates[0].label}</strong>
							<span class="text-muted-foreground">
								({r.candidates[0].context} region · {reasonText[r.candidates[0].reason] ?? r.candidates[0].reason})
							</span>
						{:else}
							<span class="text-destructive">→ no matching district. A reviewer must choose one.</span>
						{/if}
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>
