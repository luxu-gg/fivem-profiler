/**
 * Parses FiveM profiler JSON (Chrome Trace Event Format) into actionable metrics.
 * Timestamps are in microseconds per Chrome trace spec.
 */

const HITCH_THRESHOLD_US = 25_000; // 25ms

export type ProfileDataType = 'browser' | 'raw';

/** Normalizes and infers profile data format. Returns events array and detected type. */
export function normalizeProfileData(json: unknown): { events: TraceEvent[]; type: ProfileDataType } {
	if (json && typeof json === 'object' && 'traceEvents' in json) {
		const raw = json as { traceEvents?: unknown };
		const arr = Array.isArray(raw.traceEvents) ? raw.traceEvents : [];
		return { events: arr as TraceEvent[], type: 'raw' };
	}
	if (Array.isArray(json)) {
		return { events: json as TraceEvent[], type: 'browser' };
	}
	return { events: [], type: 'browser' };
}

/** Extracts direct profile URL. If Chrome DevTools URL with loadTimelineFromURL, returns that; else returns the URL as-is. */
export function extractProfileUrl(inputUrl: string): string | null {
	const trimmed = inputUrl.trim();
	if (!trimmed) return null;
	try {
		const url = new URL(trimmed);
		const loadFrom = url.searchParams.get('loadTimelineFromURL');
		return loadFrom ?? url.href;
	} catch {
		return null;
	}
}

/** Fuzzy match: query characters must appear in order within text (case-insensitive). */
export function fuzzyMatch(text: string, query: string): boolean {
	if (!query.trim()) return true;
	const q = query.toLowerCase().trim();
	const t = text.toLowerCase();
	let i = 0;
	for (let j = 0; j < t.length && i < q.length; j++) {
		if (t[j] === q[i]) i++;
	}
	return i === q.length;
}

export interface ScriptMetric {
	name: string;
	value: number;
	/** For hitch driver: count of hitches this script was present during */
	count?: number;
}

export interface ProfileAnalysis {
	/** Most total CPU time (ms) - "HOG" */
	hog: ScriptMetric[];
	/** Worst single tick (ms) - "SPIKE" */
	spike: ScriptMetric[];
	/** Present during hitches - "HITCH DRIVER" */
	hitchDriver: ScriptMetric[];
	/** Total hitch count (frames > 25ms) */
	hitchCount: number;
	/** Warning count (e.g. ticks > 16ms) */
	warningCount: number;
	/** Detected format: browser export (Chrome trace array) or raw FiveM ({ traceEvents }) */
	dataType: ProfileDataType;
}

interface TraceEvent {
	ph: string;
	name: string;
	ts: number;
	pid?: number;
	tid?: number;
	cat?: string;
	args?: Record<string, unknown>;
}

interface Span {
	name: string;
	start: number;
	end: number;
	tid: number;
}

function parseTraceEvents(events: TraceEvent[]): Span[] {
	const spans: Span[] = [];
	const stacks = new Map<number, { name: string; ts: number }[]>();

	const timingEvents = events.filter(
		(e) => e.cat === 'blink.user_timing' && (e.ph === 'B' || e.ph === 'E')
	);

	for (const e of timingEvents) {
		const tid = e.tid ?? 0;
		if (!stacks.has(tid)) stacks.set(tid, []);

		const stack = stacks.get(tid)!;

		if (e.ph === 'B') {
			stack.push({ name: e.name, ts: e.ts });
		} else if (e.ph === 'E') {
			// Pop until we find matching name (nested events)
			let found = false;
			for (let i = stack.length - 1; i >= 0; i--) {
				if (stack[i].name === e.name) {
					spans.push({
						name: e.name,
						start: stack[i].ts,
						end: e.ts,
						tid
					});
					stack.splice(i, 1);
					found = true;
					break;
				}
			}
			if (!found && stack.length > 0) {
				// Unmatched E - pop top (lenient)
				const top = stack.pop()!;
				spans.push({ name: top.name, start: top.ts, end: e.ts, tid });
			}
		}
	}

	return spans;
}

function spansToMs(durUs: number): number {
	return Math.round((durUs / 1000) * 100) / 100;
}

export function parseProfile(json: unknown): ProfileAnalysis {
	const { events, type: dataType } = normalizeProfileData(json);
	const spans = parseTraceEvents(events);

	// Aggregate by script name
	const totalTime = new Map<string, number>();
	const maxSingleTick = new Map<string, number>();

	for (const s of spans) {
		const dur = s.end - s.start;
		if (dur <= 0) continue;

		const prev = totalTime.get(s.name) ?? 0;
		totalTime.set(s.name, prev + dur);

		const curMax = maxSingleTick.get(s.name) ?? 0;
		maxSingleTick.set(s.name, Math.max(curMax, dur));
	}

	// Hitch detection: Resource Manager Tick frames > 25ms
	const resourceManagerSpans = spans.filter((s) => s.name === 'Resource Manager Tick');
	const hitches: { start: number; end: number }[] = [];
	for (const s of resourceManagerSpans) {
		const dur = s.end - s.start;
		if (dur >= HITCH_THRESHOLD_US) {
			hitches.push({ start: s.start, end: s.end });
		}
	}

	// Which scripts were active during hitches?
	const hitchDriverCount = new Map<string, number>();
	for (const h of hitches) {
		const active = new Set<string>();
		for (const s of spans) {
			// Overlap: s overlaps h if s.start < h.end && s.end > h.start
			if (s.start < h.end && s.end > h.start) {
				active.add(s.name);
			}
		}
		for (const name of active) {
			hitchDriverCount.set(name, (hitchDriverCount.get(name) ?? 0) + 1);
		}
	}

	// Warnings: ticks > 16ms (common 60fps budget)
	const WARNING_THRESHOLD_US = 16_000;
	let warningCount = 0;
	for (const s of spans) {
		if (s.end - s.start >= WARNING_THRESHOLD_US) warningCount++;
	}

	// Build sorted arrays
	const hog: ScriptMetric[] = Array.from(totalTime.entries())
		.map(([name, durUs]) => ({ name, value: spansToMs(durUs) }))
		.sort((a, b) => b.value - a.value)
		.slice(0, 50);

	const spike: ScriptMetric[] = Array.from(maxSingleTick.entries())
		.map(([name, durUs]) => ({ name, value: spansToMs(durUs) }))
		.sort((a, b) => b.value - a.value)
		.slice(0, 50);

	const hitchDriver: ScriptMetric[] = Array.from(hitchDriverCount.entries())
		.map(([name, count]) => ({ name, value: 0, count }))
		.sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
		.slice(0, 50);

	return {
		hog,
		spike,
		hitchDriver,
		hitchCount: hitches.length,
		warningCount,
		dataType
	};
}
