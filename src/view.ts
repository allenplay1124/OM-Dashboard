import { App, ItemView, Notice, setIcon, TFile, WorkspaceLeaf } from 'obsidian';
import { mountBackgroundEffect } from './backgroundEffect';
import { countDashboard, DashboardCounts } from './counters';
import { DotpmOption, openDotpmTask, readDotpmMeta } from './dotpm';
import { Lang, resolveLanguage, t, weekdays } from './i18n';
import { normalizeBackgroundEffect, normalizeRssFeeds, OMDashboardSettings } from './settings';
import { collectHeatmap, renderHeatmap } from './heatmap';
import { collectGraph, mountGraph } from './graph';
import { openQuickJumpModal } from './quickJump';
import { collectRecentNotes, collectRecentTasks, RecentNote, RecentTask, recentSignature } from './recent';
import { renderRssCard } from './rss';
import { collectTagCloud, renderTagCloud } from './tags';

export const VIEW_TYPE_OM_DASHBOARD = 'om-dashboard';

type CommandApp = App & {
	commands: { executeCommandById(id: string): Promise<void> };
};

type SearchHost = App & {
	internalPlugins?: {
		getEnabledPluginById?: (id: string) => {
			openGlobalSearch?: (query: string) => void;
		} | null;
	};
};

export class OMDashboardView extends ItemView {
	private readonly settings: OMDashboardSettings;
	private lastCounts?: DashboardCounts;
	private lastSignature?: string;
	private cleanups: Array<() => void> = [];
	private greetingEl?: HTMLElement;
	private dateCardEl?: HTMLElement;
	private autoRefreshTimer?: number;

	constructor(leaf: WorkspaceLeaf, settings: OMDashboardSettings) {
		super(leaf);
		this.settings = settings;
	}

	getViewType(): string {
		return VIEW_TYPE_OM_DASHBOARD;
	}

	getDisplayText(): string {
		return 'Om dashboard';
	}

	getIcon(): string {
		return 'layout-dashboard';
	}

	async onOpen(): Promise<void> {
		this.rebuild();
		this.startAutoRefresh();
	}

	async onClose(): Promise<void> {
		if (this.autoRefreshTimer) {
			window.clearInterval(this.autoRefreshTimer);
			this.autoRefreshTimer = undefined;
		}
		for (const fn of this.cleanups) fn();
		this.cleanups = [];
	}

	/* Rebuild only for settings/date changes; count changes update text in place. */
	rebuild(): void {
		this.render();
	}

	refresh(): void {
		const counts = countDashboard(this.app, this.settings.notesRoot);
		const heatmap = collectHeatmap(this.app, this.settings);
		const graph = collectGraph(this.app, this.settings);
		const notes = collectRecentNotes(this.app, this.settings);
		const tasks = collectRecentTasks(this.app);
		const tags = collectTagCloud(this.app);
		const signature =
			JSON.stringify(counts) +
			'|' +
			JSON.stringify(heatmap.buckets) +
			'|' +
			graph.nodes.length +
			'|' +
			graph.links.length +
			'|' +
			recentSignature(notes, tasks) +
			'|' +
			tags.map((item) => `${item.tag}:${item.count}`).join(',');
		if (this.lastSignature && signature === this.lastSignature) return;
		this.lastSignature = signature;
		this.lastCounts = counts;
		this.render();
	}

	private getAccentColor(): string {
		const body = getComputedStyle(document.body).getPropertyValue('--interactive-accent').trim();
		if (body) return body;
		const root = getComputedStyle(document.documentElement).getPropertyValue('--interactive-accent').trim();
		return root || '#65B2AB';
	}

	private render(): void {
		for (const fn of this.cleanups) fn();
		this.cleanups = [];

		const root = this.contentEl;
		root.empty();
		root.addClass('om-dashboard');
		root.removeClass('om-effect-snow', 'om-effect-sakura');
		const effect = normalizeBackgroundEffect(this.settings.backgroundEffect);
		if (effect !== 'none') root.addClass(`om-effect-${effect}`);
		root.style.setProperty('--om-accent', this.getAccentColor());
		const lang = resolveLanguage(this.settings.language);

		this.renderHero(root, lang);
		const cards = root.createDiv({ cls: 'om-cards' });
		this.dateCardEl = cards.createDiv({ cls: 'om-card om-date-card' });
		this.renderDateCard(this.dateCardEl, lang);
		this.renderActionsCard(cards.createDiv({ cls: 'om-card om-actions-card' }), lang);
		this.renderStatsCard(cards.createDiv({ cls: 'om-card om-stats-card' }), lang);

		const heatmapCard = cards.createDiv({ cls: 'om-card om-heatmap-card' });
		const heatmapData = collectHeatmap(this.app, this.settings);
		renderHeatmap(heatmapCard, heatmapData.buckets, heatmapData.start, heatmapData.total, lang, t);

		const graphCard = cards.createDiv({ cls: 'om-card om-graph-card' });
		const graphData = collectGraph(this.app, this.settings);
		const destroy = mountGraph(graphCard, graphData, this.app, lang, t, this.getAccentColor());
		this.cleanups.push(destroy);

		const recentNotes = collectRecentNotes(this.app, this.settings);
		this.renderRecentNotesCard(
			cards.createDiv({ cls: 'om-card om-recent-notes-card' }),
			recentNotes,
			lang,
		);

		const recentTasks = collectRecentTasks(this.app);
		this.renderRecentTasksCard(
			cards.createDiv({ cls: 'om-card om-recent-tasks-card' }),
			recentTasks,
			lang,
		);

		const tags = collectTagCloud(this.app);
		renderTagCloud(
			cards.createDiv({ cls: 'om-card om-tag-cloud-card' }),
			tags,
			lang,
			t,
			(tag) => this.openSearch(`tag:${tag.replace(/^#/, '')}`),
		);

		for (const [index, feed] of normalizeRssFeeds(this.settings.rssFeeds).entries()) {
			renderRssCard(cards.createDiv({ cls: 'om-card om-rss-card' }), feed, index, lang);
		}

		this.cleanups.push(mountBackgroundEffect(root, effect));
	}

	private renderHero(root: HTMLElement, lang: Lang): void {
		const hero = root.createDiv({ cls: 'om-hero' });
		if (this.settings.headerBackground) {
			const file = this.app.vault.getAbstractFileByPath(this.settings.headerBackground);
			if (file instanceof TFile) {
				hero.style.backgroundImage = `url("${this.app.vault.getResourcePath(file)}")`;
			}
		}

		const content = hero.createDiv({ cls: 'om-hero-content' });
		const hour = new Date().getHours();
		const greetingKey = this.getGreetingKey(hour);
		const name = this.settings.nickname.trim();
		this.greetingEl = content.createEl('h1', {
			cls: 'om-greeting',
			text: `${t(lang, greetingKey)}${name ? `，${name}` : ''}`,
		});

		const search = content.createDiv({ cls: 'om-search' });
		setIcon(search, 'search');
		const input = search.createEl('input', {
			type: 'search',
			placeholder: t(lang, 'searchPlaceholder'),
			attr: { 'aria-label': t(lang, 'searchAria') },
		});
		input.addEventListener('keydown', (event) => {
			if (event.key !== 'Enter') return;
			void this.openSearch(input.value.trim());
		});
	}

	private openSearch(query: string): void {
		const search = (this.app as SearchHost).internalPlugins?.getEnabledPluginById?.('global-search');
		if (search?.openGlobalSearch) {
			search.openGlobalSearch(query);
			return;
		}
		void this.openSearchFallback(query);
	}

	private async openSearchFallback(query: string): Promise<void> {
		await (this.app as CommandApp).commands.executeCommandById('global-search:open');
		const leaf = this.app.workspace.getLeavesOfType('search')[0];
		if (leaf) {
			const view = leaf.view as unknown as { setQuery?: (q: string) => void };
			view.setQuery?.(query);
		}
	}

	private renderDateCard(card: HTMLElement, lang: Lang): void {
		const now = new Date();
		card.createSpan({ cls: 'om-date-year', text: String(now.getFullYear()) });
		card.createSpan({
			cls: 'om-date-month',
			text: String(now.getMonth() + 1).padStart(2, '0'),
		});
		card.createDiv({ cls: 'om-date-day', text: String(now.getDate()).padStart(2, '0') });
		card.createDiv({
			cls: 'om-date-weekday',
			text: weekdays(lang)[now.getDay()] ?? '',
		});
	}

	private getGreetingKey(hour: number): 'greetingMorning' | 'greetingAfternoon' | 'greetingEvening' {
		if (hour >= 6 && hour < 11) return 'greetingMorning';
		if (hour >= 11 && hour < 18) return 'greetingAfternoon';
		return 'greetingEvening';
	}

	private startAutoRefresh(): void {
		if (this.autoRefreshTimer) window.clearInterval(this.autoRefreshTimer);
		this.autoRefreshTimer = window.setInterval(() => {
			this.updateTimeDependent();
		}, 60 * 60 * 1000);
	}

	private updateTimeDependent(): void {
		const lang = resolveLanguage(this.settings.language);
		this.updateGreeting(lang);
		this.updateDateCard(lang);
	}

	private updateGreeting(lang: Lang): void {
		if (!this.greetingEl?.isConnected) return;
		const hour = new Date().getHours();
		const greetingKey = this.getGreetingKey(hour);
		const name = this.settings.nickname.trim();
		this.greetingEl.setText(`${t(lang, greetingKey)}${name ? `，${name}` : ''}`);
	}

	private updateDateCard(lang: Lang): void {
		if (!this.dateCardEl?.isConnected) return;
		this.dateCardEl.empty();
		this.renderDateCard(this.dateCardEl, lang);
	}

	private renderActionsCard(card: HTMLElement, lang: Lang): void {
		card.createDiv({ cls: 'om-card-title', text: t(lang, 'quickAdd') });
		const actions: Array<[string, string, () => void | Promise<void>]> = [
			['file-plus', t(lang, 'newNote'), () => this.createNote(lang)],
			['folder-plus', t(lang, 'newProject'), () => this.runDotpm('new-project', lang)],
			['list-todo', t(lang, 'newTask'), () => this.runDotpm('new-task', lang)],
			['file-text', t(lang, 'goToNote'), () => openQuickJumpModal(this.app, this.settings, 'note', lang)],
			['folder-open', t(lang, 'goToProject'), () => openQuickJumpModal(this.app, this.settings, 'project', lang)],
			['list-checks', t(lang, 'goToTask'), () => openQuickJumpModal(this.app, this.settings, 'task', lang)],
		];
		const grid = card.createDiv({ cls: 'om-actions-grid' });
		for (const [icon, label, action] of actions) {
			const button = grid.createEl('button', { cls: 'om-action mod-cta' });
			setIcon(button, icon);
			button.appendText(label);
			button.addEventListener('click', () => void action());
		}
	}

	private renderStatsCard(card: HTMLElement, lang: Lang): void {
		const counts = countDashboard(this.app, this.settings.notesRoot);
		this.lastCounts = counts;
		card.createDiv({ cls: 'om-card-title', text: t(lang, 'stats') });

		const primary = card.createDiv({ cls: 'om-stat-primary' });
		const figures: Array<[string, number]> = [
			[t(lang, 'notes'), counts.notes],
			[t(lang, 'projects'), counts.projects],
			[t(lang, 'tasks'), counts.tasks],
		];
		for (const [label, value] of figures) {
			const figure = primary.createDiv({ cls: 'om-stat-figure' });
			figure.createSpan({ cls: 'om-stat-value', text: String(value) });
			figure.createSpan({ cls: 'om-stat-label', text: label });
		}

		const breakdowns = card.createDiv({ cls: 'om-stat-breakdowns' });
		if (counts.tasks === 0) {
			breakdowns.createDiv({ cls: 'om-stat-empty', text: t(lang, 'noTasks') });
			return;
		}

		const meta = readDotpmMeta(this.app);
		const renderGroup = (title: string, data: Record<string, number>, options: DotpmOption[]) => {
			const group = breakdowns.createDiv({ cls: 'om-stat-group' });
			group.createDiv({ cls: 'om-stat-group-title', text: title });

			const order = new Map(options.map((option, index) => [option.id, index]));
			const optionById = new Map(options.map((option) => [option.id, option]));
			const rows = Object.entries(data)
				.filter(([, value]) => value > 0)
				.sort((a, b) => {
					const ai = order.get(a[0]);
					const bi = order.get(b[0]);
					if (ai !== undefined && bi !== undefined) return ai - bi;
					if (ai !== undefined) return -1;
					if (bi !== undefined) return 1;
					return b[1] - a[1];
				});

			for (const [key, value] of rows) {
				const option = optionById.get(key);
				const row = group.createDiv({ cls: 'om-stat-row' });
				if (option?.color) {
					row.createSpan({ cls: 'om-stat-dot' }).style.backgroundColor = option.color;
				}
				const label = key === 'unset' ? t(lang, 'unset') : option?.label ?? key;
				row.createSpan({ cls: 'om-stat-label', text: label });
				row.createDiv({ cls: 'om-stat-leader' });
				row.createSpan({ cls: 'om-stat-value', text: String(value) });
			}
		};
		renderGroup(t(lang, 'taskByStatus'), counts.taskByStatus, meta?.statuses ?? []);
		renderGroup(t(lang, 'taskByPriority'), counts.taskByPriority, meta?.priorities ?? []);
	}

	private renderRecentNotesCard(card: HTMLElement, notes: RecentNote[], lang: Lang): void {
		card.createDiv({ cls: 'om-card-title', text: t(lang, 'recentNotes') });
		if (!notes.length) {
			card.createDiv({ cls: 'om-card-empty', text: t(lang, 'noRecentNotes') });
			return;
		}

		const list = card.createDiv({ cls: 'om-recent-list' });
		for (const note of notes) {
			const row = list.createEl('button', {
				cls: 'om-recent-item',
				attr: { title: note.file.path },
			});
			if (note.category) {
				row.createSpan({ cls: 'om-recent-category', text: note.category });
				row.createSpan({ cls: 'om-recent-sep', text: '/' });
			}
			row.createSpan({ cls: 'om-recent-title', text: note.title });
			row.addEventListener('click', () => void this.app.workspace.getLeaf(false).openFile(note.file));
		}
	}

	private renderRecentTasksCard(card: HTMLElement, tasks: RecentTask[], lang: Lang): void {
		card.createDiv({ cls: 'om-card-title', text: t(lang, 'recentTasks') });
		if (!tasks.length) {
			card.createDiv({ cls: 'om-card-empty', text: t(lang, 'noRecentTasks') });
			return;
		}

		const list = card.createDiv({ cls: 'om-recent-list' });
		for (const task of tasks) {
			const row = list.createEl('button', {
				cls: 'om-task-item',
				attr: { title: task.file.path },
			});
			const line = row.createDiv({ cls: 'om-task-line' });
			if (task.project) {
				line.createSpan({ cls: 'om-task-project', text: task.project });
				line.createSpan({ cls: 'om-recent-sep', text: '/' });
			}
			line.createSpan({ cls: 'om-task-title', text: task.title });
			row.createDiv({
				cls: 'om-task-meta',
				text: [task.start || '—', task.due || '—', task.progress || '—'].join('/'),
			});
			row.addEventListener('click', () => void openDotpmTask(this.app, task.file, false));
		}
	}

	private async createNote(lang: Lang): Promise<void> {
		const folder = this.settings.notesRoot.trim().replace(/^\/+|\/+$/g, '');
		const base = folder ? `${folder}/${t(lang, 'unnamed')}` : t(lang, 'unnamed');
		let path = `${base}.md`;
		let index = 1;
		while (this.app.vault.getAbstractFileByPath(path)) {
			path = `${base} ${index}.md`;
			index += 1;
		}
		try {
			const file = await this.app.vault.create(path, '');
			await this.app.workspace.getLeaf(false).openFile(file);
		} catch (error) {
			new Notice(`${t(lang, 'cannotCreateNote')}${String(error)}`);
		}
	}

	private async runDotpm(command: 'new-project' | 'new-task', lang: Lang): Promise<void> {
		try {
			await (this.app as CommandApp).commands.executeCommandById(`project-manager:${command}`);
		} catch (error) {
			new Notice(`${t(lang, 'cannotRunDotpm')}${String(error)}`);
		}
	}
}
