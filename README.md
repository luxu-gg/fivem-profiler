# FiveM Profiler Visualizer

**Official repo for [fivemprofiler.com](https://fivemprofiler.com)**

A sleek, client-side web app to analyze FiveM script performance from Chrome trace profiler exports. Upload a profile JSON, paste a URL, or load from Chrome DevTools—then explore HOG, SPIKE, and hitch driver data in a clean, filterable interface.

## Features

- **Upload or paste URL** — Drop a profile file, paste a direct JSON URL, or use a Chrome DevTools `loadTimelineFromURL` link
- **Three metrics** — HOG (most total CPU time), SPIKE (worst single tick), HITCH DRIVER (scripts present during hitches &gt;25ms)
- **Fuzzy search** — Filter results by script name
- **Click to copy** — Copy script names with one click; text is selectable
- **Download profiler** — Export the current profile for sharing
- **Format detection** — Handles both browser exports (Chrome trace array) and raw FiveM `{ traceEvents }` format

## Quick Start

```bash
bun install
bun run dev
```

Open [http://localhost:5173](http://localhost:5173).

## Deploy with Docker

```bash
docker build -t fivem-profiler .
docker run -p 3000:3000 fivem-profiler
```

## How to Get a Profile

In FiveM (F8 console):

```
profiler saveJSON my-profile.json
```

Or use the in-game profiler and export via Chrome DevTools. The visualizer accepts both formats automatically.

## Tech Stack

- [SvelteKit](https://kit.svelte.dev/) — Svelte 5, TypeScript
- [Bun](https://bun.sh/) — Package manager & build
- Chrome Trace Event Format — Parsed client-side, no server processing

## License

MIT — see [LICENSE](LICENSE).
