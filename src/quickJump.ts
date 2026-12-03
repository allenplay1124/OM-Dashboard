import { App, FuzzyMatch, FuzzySuggestModal, Keymap, PaneType, TFile } from 'obsidian';
import { openDotpmTask, readDotpmMeta } from './dotpm';
import { Lang, t } from './i18n';
import { asText, collectAllNotes, formatDate, linkText } from './recent';
import { OMDashboardSettings } from './settings';

export type JumpTarget = 'note' | 'project' | 'task';

interface JumpItem {
	file: TFile;
	title: string;
	searchText: string;
	subtitle: string;
}

type OpenHandler = (file: TFile, newLeaf: PaneType | boolean) => void | Promise<void>;

class QuickJumpModal extends FuzzySuggestModal<JumpItem> {
	private readonly items: JumpItem[];
	private readonly openHandler: OpenHandler;

	constructor(
		app: App,
		items: JumpItem[],
		placeholder: string,
		emptyText: string,
		openHandler: OpenHandler,
	) {
		super(app);
		this.items = items;
		this.openHandler = openHandler;
		this.setPlaceholder(placeholder);
		this.emptyStateText = emptyText;
	}

	getItems(): JumpItem[] {
		return this.items;
	}

	getItemText(item: JumpItem): string {
		return item.searchText;
	}

	renderSuggestion(match: FuzzyMatch<JumpItem>, el: HTMLElement): void {
		const { item } = match;
		el.createDiv({ cls: 'suggestion-title', text: item.title });
		if (item.subtitle) {
			el.createDiv({ cls: 'suggestion-note', text: item.subtitle });
		}
	}

	onChooseItem(item: JumpItem, evt: MouseEvent | KeyboardEvent): void {
		void this.openHandler(item.file, Keymap.isModEvent(evt));
	}
}

function collectNoteItems(app: App, settings: OMDashboardSettings): JumpItem[] {
	return collectAllNotes(app, settings).map((note) => ({
		file: note.file,
		title: note.title,
		subtitle: note.category,
		searchText: note.category ? `${note.category}/${note.title}` : note.title,
	}));
}

function collectProjectItems(app: App): JumpItem[] {
	const meta = readDotpmMeta(app);
	const statusLabels = new Map((meta?.statuses ?? []).map((s) => [s.id, s.label]));
	const items: JumpItem[] = [];

	for (const file of app.vault.getMarkdownFiles()) {
		const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
		if (frontmatter?.['pm-project'] !== true) continue;

		const title = asText(frontmatter?.['title']) || file.basename;
		const statusId = asText(frontmatter?.['status']);
		const status = statusId ? statusLabels.get(statusId) ?? statusId : '';
		const folder = file.parent && file.parent.path !== '/' ? file.parent.path : '';
		const subtitle = [status, folder].filter(Boolean).join(' · ');

		items.push({
			file,
			title,
			subtitle,
			searchText: subtitle ? `${title} ${subtitle}` : title,
		});
	}

	items.sort((a, b) => b.file.stat.mtime - a.file.stat.mtime);
	return items;
}

function collectTaskItems(app: App): JumpItem[] {
	const meta = readDotpmMeta(app);
	const statusLabels = new Map((meta?.statuses ?? []).map((s) => [s.id, s.label]));
	const items: Array<JumpItem & { due: string }> = [];

	for (const file of app.vault.getMarkdownFiles()) {
		const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
		if (frontmatter?.['pm-task'] !== true) continue;

		const title = asText(frontmatter?.['title']) || file.basename;
		const projectFolder = file.parent?.parent;
		const project =
			linkText(frontmatter?.['projectId']) ||
			(projectFolder && projectFolder.path !== '/' ? projectFolder.name : '');
		const statusId = asText(frontmatter?.['status']);
		const status = statusId ? statusLabels.get(statusId) ?? statusId : '';
		const due = formatDate(frontmatter?.['due']);
		const subtitle = [project, status, due].filter(Boolean).join(' · ');

		items.push({
			file,
			title,
			subtitle,
			searchText: project ? `${project} / ${title}` : title,
			due,
		});
	}

	items.sort((a, b) => {
		if (a.due && b.due) return a.due.localeCompare(b.due);
		if (a.due) return -1;
		if (b.due) return 1;
		return b.file.stat.mtime - a.file.stat.mtime;
	});

	return items;
}

/** Open a searchable modal listing all notes, projects, or tasks. */
export function openQuickJumpModal(
	app: App,
	settings: OMDashboardSettings,
	target: JumpTarget,
	lang: Lang,
): void {
	const openFile: OpenHandler = (file, newLeaf) => app.workspace.getLeaf(newLeaf).openFile(file);
	const config: Record<
		JumpTarget,
		{ items: () => JumpItem[]; placeholder: string; empty: string; onOpen: OpenHandler }
	> = {
		note: {
			items: () => collectNoteItems(app, settings),
			placeholder: t(lang, 'searchNotesPlaceholder'),
			empty: t(lang, 'noRecentNotes'),
			onOpen: openFile,
		},
		project: {
			items: () => collectProjectItems(app),
			placeholder: t(lang, 'searchProjectsPlaceholder'),
			empty: t(lang, 'emptyProjects'),
			onOpen: openFile,
		},
		task: {
			items: () => collectTaskItems(app),
			placeholder: t(lang, 'searchTasksPlaceholder'),
			empty: t(lang, 'noTasks'),
			onOpen: (file, newLeaf) => openDotpmTask(app, file, newLeaf),
		},
	};

	const { items, placeholder, empty, onOpen } = config[target];
	new QuickJumpModal(app, items(), placeholder, empty, onOpen).open();
}
