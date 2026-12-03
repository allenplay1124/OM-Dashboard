import { App, PaneType, TFile } from 'obsidian';

export interface DotpmOption {
	id: string;
	label: string;
	color?: string;
	complete?: boolean;
}

export interface DotpmMeta {
	statuses: DotpmOption[];
	priorities: DotpmOption[];
}

type DotpmPlugin = {
	settings?: Record<string, unknown>;
	router?: {
		openTask?: (state: { filePath: string }) => Promise<void>;
	};
};

type DotpmHost = App & {
	plugins?: {
		plugins?: Record<string, DotpmPlugin>;
	};
};

function parseOptions(value: unknown): DotpmOption[] {
	if (!Array.isArray(value)) return [];
	const options: DotpmOption[] = [];
	for (const item of value) {
		if (!item || typeof item !== 'object') continue;
		const { id, label, color, complete } = item as Record<string, unknown>;
		if (typeof id !== 'string' || typeof label !== 'string') continue;
		options.push({
			id,
			label,
			color: typeof color === 'string' ? color : undefined,
			complete: complete === true,
		});
	}
	return options;
}

/* dotpm exposes its live settings on its plugin instance; fall back to raw ids if absent. */
export function readDotpmMeta(app: App): DotpmMeta | null {
	const settings = (app as DotpmHost).plugins?.plugins?.['project-manager']?.settings;
	if (!settings) return null;
	const statuses = parseOptions(settings['statuses']);
	const priorities = parseOptions(settings['priorities']);
	if (!statuses.length && !priorities.length) return null;
	return { statuses, priorities };
}

/** Open a task in dotpm's task view, falling back to its markdown file if dotpm is absent. */
export async function openDotpmTask(
	app: App,
	file: TFile,
	newLeaf: PaneType | boolean,
): Promise<void> {
	const plugin = (app as DotpmHost).plugins?.plugins?.['project-manager'];
	if (plugin?.router?.openTask && !newLeaf) {
		await plugin.router.openTask({ filePath: file.path });
		return;
	}
	if (plugin) {
		const leaf = app.workspace.getLeaf(newLeaf || 'tab');
		await leaf.setViewState({ type: 'pm-task', state: { filePath: file.path } });
		await app.workspace.revealLeaf(leaf);
		return;
	}
	await app.workspace.getLeaf(newLeaf).openFile(file);
}
