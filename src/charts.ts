import { HeatmapData, renderHeatmap } from './heatmap';
import { Lang } from './i18n';

export type ChartTab = 'heatmap' | 'monthly';

export interface ChartsState {
	tab: ChartTab;
}

export interface MonthlyNotes {
	year: number;
	months: number[];
	total: number;
}

function monthLabel(lang: Lang, month: number): string {
	if (lang === 'en') return new Date(2000, month, 1).toLocaleDateString('en', { month: 'short' });
	return `${month + 1}月`;
}

function renderMonthlyBars(
	container: HTMLElement,
	data: MonthlyNotes,
	lang: Lang,
	t: (lang: Lang, key: string) => string,
): void {
	if (data.total === 0) {
		container.createDiv({ cls: 'om-charts-empty', text: t(lang, 'monthlyEmpty') });
		return;
	}

	const max = Math.max(...data.months, 1);
	const chart = container.createDiv({ cls: 'om-bars' });

	const axis = chart.createDiv({ cls: 'om-bars-axis' });
	const ticks = max >= 2 ? [max, Math.round(max / 2), 0] : [max, 0];
	for (const tick of ticks) {
		axis.createSpan({ text: String(tick) });
	}

	const plot = chart.createDiv({ cls: 'om-bars-plot' });
	for (let month = 0; month < 12; month++) {
		const value = data.months[month] ?? 0;
		const column = plot.createDiv({ cls: 'om-bar-col' });
		column.setAttr('title', `${monthLabel(lang, month)} · ${value}`);
		const track = column.createDiv({ cls: 'om-bar-track' });
		const bar = track.createDiv({ cls: 'om-bar' });
		bar.style.height = `${(value / max) * 100}%`;
		if (value === 0) bar.addClass('is-empty');
		column.createSpan({ cls: 'om-bar-month', text: monthLabel(lang, month) });
	}

	container.createDiv({
		cls: 'om-charts-total',
		text: `${data.year} · ${t(lang, 'monthlyTotal').replace('{n}', String(data.total))}`,
	});
}

export function renderChartsCard(
	container: HTMLElement,
	heatmap: HeatmapData,
	monthly: MonthlyNotes,
	lang: Lang,
	t: (lang: Lang, key: string) => string,
	state: ChartsState,
): void {
	container.createDiv({ cls: 'om-card-title', text: t(lang, 'heatmap') });

	const tabs = container.createDiv({ cls: 'om-charts-tabs' });
	const panel = container.createDiv({ cls: 'om-charts-panel' });
	const buttons = new Map<ChartTab, HTMLButtonElement>();

	const draw = (): void => {
		panel.empty();
		for (const [tab, button] of buttons) button.toggleClass('is-active', tab === state.tab);
		if (state.tab === 'monthly') {
			renderMonthlyBars(panel, monthly, lang, t);
		} else {
			renderHeatmap(panel, heatmap.buckets, heatmap.start, heatmap.total, lang, t);
		}
	};

	const options: Array<[ChartTab, string]> = [
		['heatmap', t(lang, 'chartTabHeatmap')],
		['monthly', t(lang, 'chartTabMonthly')],
	];
	for (const [tab, label] of options) {
		const button = tabs.createEl('button', { cls: 'om-charts-tab', text: label });
		button.addEventListener('click', () => {
			state.tab = tab;
			draw();
		});
		buttons.set(tab, button);
	}

	draw();
}
