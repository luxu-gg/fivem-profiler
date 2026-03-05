<script lang="ts">
	import favicon from '$lib/assets/favicon.svg';

	let { children } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<div class="layout">{@render children()}</div>

<style>
	:global(html) {
		scrollbar-width: thin;
		scrollbar-color: rgba(139, 146, 160, 0.35) transparent;
	}
	:global(html)::-webkit-scrollbar {
		width: 5px;
	}
	:global(html)::-webkit-scrollbar-track {
		background: transparent;
	}
	:global(html)::-webkit-scrollbar-thumb {
		background: rgba(139, 146, 160, 0.35);
		border-radius: 3px;
	}
	:global(html)::-webkit-scrollbar-thumb:hover {
		background: rgba(139, 146, 160, 0.5);
	}
	:global(body) {
		margin: 0;
		background: #0c0e10;
	}
	.layout {
		min-height: 100vh;
	}
</style>
