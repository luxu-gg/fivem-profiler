<script lang="ts">
	import {
		parseProfile,
		extractProfileUrl,
		fuzzyMatch,
		type ProfileAnalysis
	} from '$lib/parseProfile';
	import { GITHUB_REPO } from '$lib/config';

	let fileInput = $state<HTMLInputElement | null>(null);
	let analysis = $state<ProfileAnalysis | null>(null);
	let rawProfileJson = $state<unknown>(null);
	let searchQuery = $state('');
	let copiedName = $state('');
	let error = $state<string | null>(null);
	let hoveredBar = $state<{ col: string; name: string; value: number; count?: number } | null>(
		null
	);
	let profileUrl = $state('');
	let isLoadingUrl = $state(false);

	async function loadFromSource(source: string | File) {
		error = null;
		analysis = null;
		rawProfileJson = null;
		searchQuery = '';
		try {
			const text =
				typeof source === 'string'
					? await fetch(source).then((r) => {
							if (!r.ok) throw new Error(`Failed to fetch: ${r.status} ${r.statusText}`);
							return r.text();
						})
					: await source.text();
			const json = JSON.parse(text);
			rawProfileJson = json;
			analysis = parseProfile(json);
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to parse profile.';
		}
	}

	function downloadProfile() {
		if (!rawProfileJson) return;
		const blob = new Blob([JSON.stringify(rawProfileJson)], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `fivem-profile-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`;
		a.click();
		URL.revokeObjectURL(url);
	}

	async function loadFromUrl() {
		const resolved = extractProfileUrl(profileUrl);
		if (!resolved) {
			error = 'Enter a valid URL (direct JSON or Chrome DevTools URL with loadTimelineFromURL)';
			return;
		}
		isLoadingUrl = true;
		error = null;
		analysis = null;
		try {
			await loadFromSource(resolved);
		} finally {
			isLoadingUrl = false;
		}
	}

	async function handleFile(files: FileList | null) {
		if (!files?.length) return;
		const file = files[0];
		if (!file.name.endsWith('.json')) {
			error = 'Please upload a JSON profile file.';
			return;
		}
		await loadFromSource(file);
	}

	function handleDrop(e: DragEvent) {
		e.preventDefault();
		handleFile(e.dataTransfer?.files ?? null);
	}

	function handleDragOver(e: DragEvent) {
		e.preventDefault();
		e.dataTransfer!.dropEffect = 'copy';
	}

	async function copyName(name: string) {
		try {
			await navigator.clipboard.writeText(name);
			copiedName = name;
			setTimeout(() => (copiedName = ''), 1500);
		} catch {}
	}

	function barColor(index: number, accent: 'hog' | 'spike' | 'hitch'): string {
		if (index === 0) return 'var(--accent-1)';
		if (index === 1) return 'var(--accent-2)';
		return 'var(--bar-default)';
	}

	const filteredHog = $derived(
		analysis?.hog.filter((item) => fuzzyMatch(item.name, searchQuery)) ?? []
	);
	const filteredSpike = $derived(
		analysis?.spike.filter((item) => fuzzyMatch(item.name, searchQuery)) ?? []
	);
	const filteredHitchDriver = $derived(
		analysis?.hitchDriver.filter((item) => fuzzyMatch(item.name, searchQuery)) ?? []
	);
</script>

<svelte:head>
	<link rel="preconnect" href="https://fonts.googleapis.com" />
	<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
	<link
		href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700&family=JetBrains+Mono:wght@400;500&display=swap"
		rel="stylesheet"
	/>
</svelte:head>

<div class="app">
	<header class="header">
		<div class="title-row">
			<h1>FiveM Profiler Visualizer</h1>
			<p class="subtitle">Upload and analyze script performance</p>
		</div>
		<a
			href={GITHUB_REPO}
			target="_blank"
			rel="noopener noreferrer"
			class="github-btn"
			aria-label="View source on GitHub"
		>
			<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
				<path
					d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"
				/>
			</svg>
			<span>GitHub</span>
		</a>

		{#if analysis}
			<div class="status-row">
				<span class="badge warning">Warning: {analysis.warningCount}</span>
				<span class="badge hitch">Hitch [&gt;25ms]: {analysis.hitchCount}</span>
				<span
					class="badge format"
					title={analysis.dataType === 'raw'
						? 'Raw FiveM ({ traceEvents })'
						: 'Browser export (Chrome trace array)'}
				>
					{analysis.dataType === 'raw' ? 'Raw FiveM' : 'Browser export'}
				</span>
				<span class="hint">Hover a bar for details</span>
				<button class="btn-download" onclick={downloadProfile} disabled={!rawProfileJson}>
					Download profiler
				</button>
				<button
					class="btn-back"
					onclick={() => {
						analysis = null;
						rawProfileJson = null;
						error = null;
						searchQuery = '';
					}}
				>
					← Run again
				</button>
			</div>
			<div class="search-row">
				<input
					type="search"
					class="search-input"
					placeholder="Filter scripts… (e.g. lux, oxmysql)"
					bind:value={searchQuery}
					aria-label="Filter results"
				/>
			</div>
		{/if}
	</header>

	<main class="main">
		{#if !analysis}
			<div
				class="dropzone"
				role="button"
				tabindex="0"
				onclick={(e) => {
					if (!(e.target as HTMLElement).closest('.url-section, .btn-sample, .btn-url'))
						fileInput?.click?.();
				}}
				ondrop={handleDrop}
				ondragover={handleDragOver}
				onkeydown={(e) => e.key === 'Enter' && fileInput?.click()}
			>
				<input
					bind:this={fileInput}
					type="file"
					accept=".json"
					hidden
					onchange={(e) => handleFile((e.target as HTMLInputElement).files)}
				/>
				<svg
					class="upload-icon"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.5"
				>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
					/>
				</svg>
				<p class="dropzone-text">Drop a profile JSON here, or click to browse</p>
				<p class="dropzone-hint">FiveM profiler export (Chrome trace format)</p>

				<div class="url-section" role="group" aria-label="Load from URL">
					<label for="profile-url" class="url-label">Or paste a profile URL</label>
					<div class="url-row">
						<input
							id="profile-url"
							type="url"
							class="url-input"
							placeholder="https://...profileData.json or Chrome DevTools URL"
							bind:value={profileUrl}
							onkeydown={(e) => e.key === 'Enter' && loadFromUrl()}
						/>
						<button
							class="btn-url"
							onclick={loadFromUrl}
							disabled={isLoadingUrl || !profileUrl.trim()}
						>
							{isLoadingUrl ? 'Loading…' : 'Load'}
						</button>
					</div>
				</div>
			</div>
		{:else}
			<div class="columns">
				<section class="column hog">
					<h2 class="column-title">
						<span class="tag hog">HOG</span>
						Most total CPU time
					</h2>
					<div class="list" role="list">
						{#each filteredHog as item, i}
							{@const maxVal = filteredHog[0]?.value ?? 1}
							{@const pct = (item.value / maxVal) * 100}
							<div
								class="row"
								role="listitem"
								onmouseenter={() =>
									(hoveredBar = { col: 'hog', name: item.name, value: item.value })}
								onmouseleave={() => (hoveredBar = null)}
							>
								<span class="rank">{i + 1}.</span>
								<button
									type="button"
									class="name"
									title="Click to copy"
									onclick={(e) => {
										e.stopPropagation();
										copyName(item.name);
									}}>{item.name}</button
								>
								<div class="bar-wrap">
									<div class="bar" style="width: {pct}%; background: {barColor(i, 'hog')};"></div>
								</div>
								<span class="value">{item.value.toFixed(2)}ms</span>
							</div>
						{/each}
					</div>
				</section>

				<section class="column spike">
					<h2 class="column-title">
						<span class="tag spike">SPIKE</span>
						Worst single tick
					</h2>
					<div class="list" role="list">
						{#each filteredSpike as item, i}
							{@const maxVal = filteredSpike[0]?.value ?? 1}
							{@const pct = (item.value / maxVal) * 100}
							<div
								class="row"
								role="listitem"
								onmouseenter={() =>
									(hoveredBar = { col: 'spike', name: item.name, value: item.value })}
								onmouseleave={() => (hoveredBar = null)}
							>
								<span class="rank">{i + 1}.</span>
								<button
									type="button"
									class="name"
									title="Click to copy"
									onclick={(e) => {
										e.stopPropagation();
										copyName(item.name);
									}}>{item.name}</button
								>
								<div class="bar-wrap">
									<div class="bar" style="width: {pct}%; background: {barColor(i, 'spike')};"></div>
								</div>
								<span class="value">{item.value.toFixed(2)}ms</span>
							</div>
						{/each}
					</div>
				</section>

				<section class="column hitch">
					<h2 class="column-title">
						<span class="tag hitch">HITCH DRIVER</span>
						Present during hitches
					</h2>
					<div class="list" role="list">
						{#each filteredHitchDriver as item, i}
							{@const maxCount = filteredHitchDriver[0]?.count ?? 1}
							{@const pct = ((item.count ?? 0) / maxCount) * 100}
							<div
								class="row"
								role="listitem"
								onmouseenter={() =>
									(hoveredBar = {
										col: 'hitch',
										name: item.name,
										value: item.count ?? 0,
										count: item.count
									})}
								onmouseleave={() => (hoveredBar = null)}
							>
								<span class="rank">{i + 1}.</span>
								<button
									type="button"
									class="name"
									title="Click to copy"
									onclick={(e) => {
										e.stopPropagation();
										copyName(item.name);
									}}>{item.name}</button
								>
								<div class="bar-wrap">
									<div class="bar" style="width: {pct}%; background: {barColor(i, 'hitch')};"></div>
								</div>
								<span class="value">{item.count ?? 0}x in hitches</span>
							</div>
						{/each}
					</div>
				</section>
			</div>

			{#if searchQuery && filteredHog.length === 0 && filteredSpike.length === 0 && filteredHitchDriver.length === 0}
				<p class="empty-hint">No scripts match “{searchQuery}”</p>
			{:else if analysis!.hitchDriver.length === 0 && analysis!.hog.length > 0}
				<p class="empty-hint">
					No hitches detected in this profile. Scripts appear here when frames exceed 25ms.
				</p>
			{/if}
		{/if}

		{#if error}
			<p class="error">{error}</p>
		{/if}
	</main>

	{#if copiedName}
		<div class="tooltip" role="status">Copied!</div>
	{:else if hoveredBar}
		<div class="tooltip" role="tooltip">
			<strong>{hoveredBar.name}</strong>
			{#if hoveredBar.col === 'hitch'}
				<span>{hoveredBar.count}x in hitches</span>
			{:else}
				<span>{hoveredBar.value.toFixed(2)}ms</span>
			{/if}
		</div>
	{/if}
</div>

<style>
	:global(:root) {
		--bg: #0c0e10;
		--bg-elevated: #13161a;
		--bg-card: #181c21;
		--border: #252a32;
		--text: #e4e7eb;
		--text-muted: #8b92a0;
		--accent-1: #ef4444;
		--accent-2: #eab308;
		--accent-3: #f97316;
		--bar-default: #3d4550;
	}

	.app {
		position: relative;
		min-height: 100vh;
		background: var(--bg);
		font-family: 'DM Sans', system-ui, sans-serif;
		color: var(--text);
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 2rem 1.5rem;
	}

	.app::before {
		content: '';
		position: fixed;
		inset: 0;
		background-image: radial-gradient(
			ellipse 80% 50% at 50% -20%,
			rgba(56, 62, 72, 0.4),
			transparent
		);
		pointer-events: none;
		z-index: -1;
	}

	.header {
		position: relative;
		width: 100%;
		max-width: 1400px;
		margin-bottom: 2rem;
	}

	.github-btn {
		position: absolute;
		top: 0;
		right: 0;
		display: flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.4rem 0.75rem;
		background: var(--bg-elevated);
		border: 1px solid var(--border);
		border-radius: 6px;
		color: var(--text-muted);
		font-size: 0.85rem;
		font-weight: 500;
		text-decoration: none;
		transition:
			color 0.2s,
			border-color 0.2s,
			background 0.2s;
	}

	.github-btn:hover {
		color: var(--text);
		border-color: var(--text-muted);
		background: var(--bg-card);
	}

	.github-btn svg {
		width: 18px;
		height: 18px;
	}

	.title-row {
		margin-bottom: 0.5rem;
	}

	h1 {
		font-size: 1.75rem;
		font-weight: 700;
		letter-spacing: -0.02em;
		margin: 0;
		background: linear-gradient(135deg, #fff 0%, #a8b3c4 100%);
		-webkit-background-clip: text;
		-webkit-text-fill-color: transparent;
		background-clip: text;
	}

	.subtitle {
		font-size: 0.9rem;
		color: var(--text-muted);
		margin: 0;
	}

	.status-row {
		display: flex;
		align-items: center;
		gap: 1rem;
		margin-top: 1rem;
	}

	.badge {
		font-size: 0.8rem;
		font-weight: 600;
		padding: 0.25rem 0.6rem;
		border-radius: 4px;
		font-family: 'JetBrains Mono', monospace;
	}

	.badge.warning {
		background: rgba(234, 179, 8, 0.15);
		color: #eab308;
		border: 1px solid rgba(234, 179, 8, 0.3);
	}

	.badge.hitch {
		background: rgba(239, 68, 68, 0.15);
		color: #ef4444;
		border: 1px solid rgba(239, 68, 68, 0.3);
	}

	.badge.format {
		background: rgba(139, 146, 160, 0.15);
		color: var(--text-muted);
		border: 1px solid rgba(139, 146, 160, 0.3);
	}

	.hint {
		font-size: 0.85rem;
		color: var(--text-muted);
		margin-left: auto;
	}

	.btn-download {
		font-size: 0.9rem;
		padding: 0.4rem 0.9rem;
		background: var(--bg-elevated);
		border: 1px solid var(--border);
		border-radius: 6px;
		color: var(--text);
		cursor: pointer;
		font-family: inherit;
		font-weight: 500;
		transition:
			border-color 0.2s,
			background 0.2s;
	}

	.btn-download:hover:not(:disabled) {
		background: var(--bg-card);
		border-color: var(--text-muted);
	}

	.btn-download:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.btn-back {
		font-size: 0.9rem;
		padding: 0.4rem 0.9rem;
		background: var(--bg-elevated);
		border: 1px solid var(--border);
		border-radius: 6px;
		color: var(--text);
		cursor: pointer;
		font-family: inherit;
		font-weight: 500;
		transition:
			border-color 0.2s,
			background 0.2s;
	}

	.btn-back:hover {
		background: var(--bg-card);
		border-color: var(--text-muted);
	}

	.search-row {
		width: 100%;
		max-width: 1400px;
		margin-top: 0.75rem;
		margin-bottom: -0.5rem;
	}

	.search-input {
		width: 100%;
		max-width: 320px;
		padding: 0.45rem 0.75rem 0.45rem 2rem;
		background: var(--bg-elevated);
		border: 1px solid var(--border);
		border-radius: 6px;
		color: var(--text);
		font-size: 0.9rem;
		font-family: inherit;
		background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%238b92a0' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='11' cy='11' r='8'/%3E%3Cpath d='m21 21-4.35-4.35'/%3E%3C/svg%3E");
		background-repeat: no-repeat;
		background-position: 0.6rem center;
	}

	.search-input::placeholder {
		color: var(--text-muted);
		opacity: 0.8;
	}

	.search-input:focus {
		outline: none;
		border-color: var(--text-muted);
	}

	.main {
		width: 100%;
		max-width: 1400px;
		flex: 1;
	}

	.dropzone {
		border: 2px dashed var(--border);
		border-radius: 12px;
		padding: 4rem 3rem;
		text-align: center;
		background: var(--bg-elevated);
		cursor: pointer;
		transition:
			border-color 0.2s,
			background 0.2s;
	}

	.dropzone:hover,
	.dropzone:focus-visible {
		border-color: var(--text-muted);
		background: rgba(255, 255, 255, 0.02);
		outline: none;
	}

	.upload-icon {
		width: 48px;
		height: 48px;
		margin: 0 auto 1rem;
		color: var(--text-muted);
	}

	.dropzone-text {
		font-size: 1.1rem;
		font-weight: 500;
		margin: 0 0 0.25rem;
	}

	.dropzone-hint {
		font-size: 0.85rem;
		color: var(--text-muted);
		margin: 0 0 1rem;
	}

	.url-section {
		width: 100%;
		max-width: 480px;
		margin: 0 auto 1.25rem;
	}

	.url-label {
		display: block;
		font-size: 0.8rem;
		color: var(--text-muted);
		margin-bottom: 0.4rem;
	}

	.url-row {
		display: flex;
		gap: 0.5rem;
	}

	.url-input {
		flex: 1;
		padding: 0.5rem 0.75rem;
		background: var(--bg);
		border: 1px solid var(--border);
		border-radius: 6px;
		color: var(--text);
		font-size: 0.9rem;
		font-family: inherit;
	}

	.url-input::placeholder {
		color: var(--text-muted);
		opacity: 0.7;
	}

	.url-input:focus {
		outline: none;
		border-color: var(--text-muted);
	}

	.btn-url {
		padding: 0.5rem 1rem;
		background: var(--accent-3);
		border: 1px solid rgba(249, 115, 22, 0.5);
		border-radius: 6px;
		color: #fff;
		font-size: 0.9rem;
		font-weight: 500;
		cursor: pointer;
		font-family: inherit;
		transition:
			opacity 0.2s,
			background 0.2s;
	}

	.btn-url:hover:not(:disabled) {
		background: #ea580c;
	}

	.btn-url:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.columns {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 1.5rem;
		align-items: start;
	}

	.column {
		background: var(--bg-card);
		border: 1px solid var(--border);
		border-radius: 10px;
		overflow: hidden;
		display: flex;
		flex-direction: column;
		max-height: calc(100vh - 200px);
	}

	.column-title {
		font-size: 0.95rem;
		font-weight: 600;
		padding: 1rem 1.25rem;
		margin: 0;
		border-bottom: 1px solid var(--border);
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-shrink: 0;
	}

	.tag {
		font-size: 0.7rem;
		font-weight: 700;
		letter-spacing: 0.05em;
		padding: 0.2rem 0.45rem;
		border-radius: 4px;
		font-family: 'JetBrains Mono', monospace;
	}

	.tag.hog {
		background: rgba(239, 68, 68, 0.2);
		color: #ef4444;
	}

	.tag.spike {
		background: rgba(234, 179, 8, 0.2);
		color: #eab308;
	}

	.tag.hitch {
		background: rgba(249, 115, 22, 0.2);
		color: #f97316;
	}

	.list {
		overflow-y: auto;
		padding: 0.5rem 0.75rem 0.5rem 0.5rem;
		flex: 1;
		min-height: 0;
		scrollbar-width: thin;
		scrollbar-color: rgba(139, 146, 160, 0.35) transparent;
	}

	.list::-webkit-scrollbar {
		width: 5px;
	}

	.list::-webkit-scrollbar-track {
		background: transparent;
	}

	.list::-webkit-scrollbar-thumb {
		background: rgba(139, 146, 160, 0.35);
		border-radius: 3px;
	}

	.list::-webkit-scrollbar-thumb:hover {
		background: rgba(139, 146, 160, 0.5);
	}

	.row {
		display: grid;
		grid-template-columns: auto 1fr auto auto;
		align-items: start;
		gap: 0.5rem 1rem;
		padding: 0.5rem 0.75rem;
		border-radius: 6px;
		width: 100%;
		border: none;
		background: transparent;
		color: inherit;
		font: inherit;
		cursor: default;
		text-align: left;
		transition: background 0.15s;
	}

	.row:hover {
		background: rgba(255, 255, 255, 0.04);
	}

	.rank {
		font-family: 'JetBrains Mono', monospace;
		font-size: 0.8rem;
		color: var(--text-muted);
		min-width: 1.5em;
	}

	.name {
		display: block;
		font-size: 0.85rem;
		word-break: break-word;
		overflow-wrap: break-word;
		min-width: 0;
		user-select: text;
		cursor: pointer;
		background: none;
		border: none;
		padding: 0;
		margin: 0;
		text-align: left;
		font-family: inherit;
		color: inherit;
	}

	.name:hover {
		text-decoration: underline;
		text-underline-offset: 2px;
	}

	.bar-wrap {
		min-width: 60px;
		width: 100%;
		max-width: 120px;
		height: 8px;
		background: var(--border);
		border-radius: 4px;
		overflow: hidden;
	}

	.bar {
		height: 100%;
		border-radius: 4px;
		transition: width 0.3s ease;
	}

	.value {
		font-family: 'JetBrains Mono', monospace;
		font-size: 0.8rem;
		color: var(--text-muted);
		white-space: nowrap;
	}

	.empty-hint {
		font-size: 0.85rem;
		color: var(--text-muted);
		text-align: center;
		margin-top: 1.5rem;
	}

	.error {
		color: #ef4444;
		font-size: 0.9rem;
		margin-top: 1rem;
		text-align: center;
	}

	.tooltip {
		position: fixed;
		bottom: 2rem;
		left: 50%;
		transform: translateX(-50%);
		background: var(--bg-card);
		border: 1px solid var(--border);
		border-radius: 8px;
		padding: 0.5rem 1rem;
		font-size: 0.85rem;
		box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		max-width: 90vw;
		pointer-events: none;
		z-index: 100;
	}

	.tooltip strong {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		max-width: 400px;
	}

	@media (max-width: 1000px) {
		.columns {
			grid-template-columns: 1fr;
		}

		.column {
			max-height: 400px;
		}
	}
</style>
