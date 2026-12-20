import { App, getAllTags, TFile } from 'obsidian';
import { MonthlyNotes } from './charts';
import { DashboardCounts } from './counters';
import { readDotpmMeta } from './dotpm';
import { GraphData, GraphLink, GraphNode } from './graph';
import { HeatmapData, WEEKS } from './heatmap';
import { asText, formatDate, linkText, RecentNote, RecentTask, recentSignature } from './recent';
import { OMDashboardSettings } from './settings';
import { TagCount } from './tags';

export interface DashboardData {
	counts: DashboardCounts;
	heatmap: HeatmapData;
	monthly: MonthlyNotes;
	graph: GraphData;
	notes: RecentNote[];
	tasks: RecentTask[];
	tags: TagCount[];
}

const DAY_MS = 86400000;
const RECENT_LIMIT = 10;
const TAG_LIMIT = 40;
const GRAPH_LIMIT = 120;
const FALLBACK_COMPLETE_STATUSES = new Set(['done', 'cancelled']);

function formatProgress(value: unknown): string {
	const text = asText(value);
	if (!text) return '';
	const num = Number(text);
	if (Number.isNaN(num)) return '';
	return `${Math.round(num)}%`;
}

/** One pass over the vault feeds every dashboard card, so a refresh is O(files) instead of O(cards × files). */
export function collectDashboard(app: App, settings: OMDashboardSettings): DashboardData {
	const root = settings.notesRoot.trim().replace(/^\/+|\/+$/g, '');
	const prefix = root ? `${root}/` : '';

	const today = new Date();
	today.setHours(0, 0, 0, 0);
	const heatStart = new Date(today);
	heatStart.setDate(heatStart.getDate() - heatStart.getDay() - (WEEKS - 1) * 7);
	const buckets = new Array<number>(WEEKS * 7).fill(0);
	let heatTotal = 0;

	const year = today.getFullYear();
	const months = new Array<number>(12).fill(0);
	let monthlyTotal = 0;

	let notes = 0;
	let projects = 0;
	let taskCount = 0;
	const taskByStatus: Record<string, number> = {};
	const taskByPriority: Record<string, number> = {};

	const allNotes: RecentNote[] = [];
	const graphFiles: TFile[] = [];
	const tasks: RecentTask[] = [];
	const tagCounts = new Map<string, number>();

	const meta = readDotpmMeta(app);
	const completeStatuses = new Set(FALLBACK_COMPLETE_STATUSES);
	for (const status of meta?.statuses ?? []) {
		if (status.complete) completeStatuses.add(status.id);
	}

	for (const file of app.vault.getMarkdownFiles()) {
		const cache = app.metadataCache.getFileCache(file);
		const frontmatter = cache?.frontmatter;
		const isProject = frontmatter?.['pm-project'] === true;
		const isTask = frontmatter?.['pm-task'] === true;
		const inRoot = !prefix || file.path.startsWith(prefix);

		if (isProject) {
			projects += 1;
		} else if (isTask) {
			taskCount += 1;
			const status = String(frontmatter?.['status'] ?? 'unset');
			const priority = String(frontmatter?.['priority'] ?? 'unset');
			taskByStatus[status] = (taskByStatus[status] ?? 0) + 1;
			taskByPriority[priority] = (taskByPriority[priority] ?? 0) + 1;

			if (!completeStatuses.has(asText(frontmatter?.['status']))) {
				const projectFolder = file.parent?.parent;
				tasks.push({
					file,
					project:
						linkText(frontmatter?.['projectId']) ||
						(projectFolder && projectFolder.path !== '/' ? projectFolder.name : ''),
					title: asText(frontmatter?.['title']) || file.basename,
					start: formatDate(frontmatter?.['start']),
					due: formatDate(frontmatter?.['due']),
					progress: formatProgress(frontmatter?.['progress']),
				});
			}
		} else if (inRoot) {
			notes += 1;

			const d = new Date(file.stat.ctime);
			d.setHours(0, 0, 0, 0);
			if (d >= heatStart && d <= today) {
				const idx = Math.round((d.getTime() - heatStart.getTime()) / DAY_MS);
				if (idx >= 0 && idx < buckets.length) {
					buckets[idx] = (buckets[idx] ?? 0) + 1;
					heatTotal += 1;
				}
			}
			if (d.getFullYear() === year) {
				months[d.getMonth()] = (months[d.getMonth()] ?? 0) + 1;
				monthlyTotal += 1;
			}

			graphFiles.push(file);
			const parent = file.parent;
			const atRoot = !parent || parent.path === '/' || parent.path === root;
			allNotes.push({ file, category: atRoot ? '' : parent.name, title: file.basename });
		}

		const tags = cache ? getAllTags(cache) : null;
		if (!tags) continue;
		for (const tag of new Set(tags)) {
			if (!tag) continue;
			tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
		}
	}

	allNotes.sort((a, b) => b.file.stat.mtime - a.file.stat.mtime);
	tasks.sort((a, b) => {
		if (a.due && b.due) return a.due.localeCompare(b.due);
		if (a.due) return -1;
		if (b.due) return 1;
		return b.file.stat.mtime - a.file.stat.mtime;
	});

	const tags = [...tagCounts.entries()]
		.map(([tag, count]) => ({ tag, count }))
		.sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
		.slice(0, TAG_LIMIT);

	// Graph: links between notes in the scanned set, ranked by degree, capped for the canvas.
	const index = new Map(graphFiles.map((f, i) => [f.path, i]));
	const degree = new Array<number>(graphFiles.length).fill(0);
	const rawLinks: Array<[number, number]> = [];
	for (const file of graphFiles) {
		const out = app.metadataCache.resolvedLinks[file.path] ?? {};
		const i = index.get(file.path);
		if (i === undefined) continue;
		for (const target of Object.keys(out)) {
			const j = index.get(target);
			if (j === undefined || j === i) continue;
			rawLinks.push([i, j]);
			degree[i] = (degree[i] ?? 0) + 1;
			degree[j] = (degree[j] ?? 0) + 1;
		}
	}

	const seen = new Set<string>();
	const unique: Array<[number, number]> = [];
	for (const [a, b] of rawLinks) {
		const key = a < b ? `${a}-${b}` : `${b}-${a}`;
		if (seen.has(key)) continue;
		seen.add(key);
		unique.push([a, b]);
	}

	const order = graphFiles
		.map((_, i) => i)
		.sort((a, b) => (degree[b] ?? 0) - (degree[a] ?? 0))
		.slice(0, GRAPH_LIMIT);
	const keep = new Set(order);
	const remap = new Map<number, number>();
	order.forEach((old, ni) => remap.set(old, ni));

	const nodes: GraphNode[] = order
		.map((old) => ({ old, file: graphFiles[old] }))
		.filter((entry): entry is { old: number; file: TFile } => entry.file instanceof TFile)
		.map(({ old, file }) => ({
			id: file.path,
			name: file.basename,
			file,
			degree: Number(degree[old] ?? 0),
			x: 0,
			y: 0,
			vx: 0,
			vy: 0,
		}));

	const links: GraphLink[] = [];
	for (const [a, b] of unique) {
		if (!keep.has(a) || !keep.has(b)) continue;
		links.push({ a: remap.get(a)!, b: remap.get(b)! });
	}

	const n = nodes.length;
	nodes.forEach((nd, i) => {
		const ang = (i / Math.max(n, 1)) * Math.PI * 2;
		nd.x = Math.cos(ang) * 100;
		nd.y = Math.sin(ang) * 100;
	});

	return {
		counts: { notes, projects, tasks: taskCount, taskByStatus, taskByPriority },
		heatmap: { buckets, start: heatStart, total: heatTotal },
		monthly: { year, months, total: monthlyTotal },
		graph: { nodes, links },
		notes: allNotes.slice(0, RECENT_LIMIT),
		tasks: tasks.slice(0, RECENT_LIMIT),
		tags,
	};
}

/** Cheap change detector so the view can skip needless rerenders. */
export function dashboardSignature(data: DashboardData): string {
	return (
		JSON.stringify(data.counts) +
		'|' +
		JSON.stringify(data.heatmap.buckets) +
		'|' +
		data.monthly.year +
		':' +
		JSON.stringify(data.monthly.months) +
		'|' +
		data.graph.nodes.length +
		'|' +
		data.graph.links.length +
		'|' +
		recentSignature(data.notes, data.tasks) +
		'|' +
		data.tags.map((item) => `${item.tag}:${item.count}`).join(',')
	);
}
