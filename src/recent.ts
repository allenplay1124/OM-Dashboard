import { App, TFile } from 'obsidian';
import { OMDashboardSettings } from './settings';

export interface RecentNote {
	file: TFile;
	category: string;
	title: string;
}

export interface RecentTask {
	file: TFile;
	project: string;
	title: string;
	start: string;
	due: string;
	progress: string;
}

export function asText(value: unknown): string {
	if (typeof value === 'string') return value.trim();
	if (typeof value === 'number') return String(value);
	return '';
}

/* "[[LVL專案|LVL專案]]" → "LVL專案"; plain strings pass through. */
export function linkText(value: unknown): string {
	const text = asText(value);
	const match = text.match(/^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]$/);
	if (!match) return text;
	return (match[2] ?? match[1] ?? '').trim();
}

export function formatDate(value: unknown): string {
	if (value instanceof Date && !Number.isNaN(value.getTime())) {
		return value.toISOString().slice(0, 10);
	}
	const text = asText(value);
	if (!text) return '';
	return text.slice(0, 10);
}

export function collectAllNotes(app: App, settings: OMDashboardSettings): RecentNote[] {
	const root = settings.notesRoot.trim().replace(/^\/+|\/+$/g, '');
	const prefix = root ? `${root}/` : '';

	const notes = app.vault
		.getMarkdownFiles()
		.filter((file) => {
			const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
			if (frontmatter?.['pm-project'] === true || frontmatter?.['pm-task'] === true) return false;
			if (prefix && !file.path.startsWith(prefix)) return false;
			return true;
		})
		.sort((a, b) => b.stat.mtime - a.stat.mtime);

	return notes.map((file) => {
		const parent = file.parent;
		const inRoot = !parent || parent.path === '/' || parent.path === root;
		return {
			file,
			category: inRoot ? '' : parent.name,
			title: file.basename,
		};
	});
}

/* Cheap change detector so the view can skip needless rerenders. */
export function recentSignature(notes: RecentNote[], tasks: RecentTask[]): string {
	const notePart = notes.map((note) => `${note.file.path}@${note.file.stat.mtime}`).join(',');
	const taskPart = tasks
		.map((task) => `${task.file.path}@${task.due}@${task.progress}@${task.title}`)
		.join(',');
	return `${notePart}|${taskPart}`;
}
