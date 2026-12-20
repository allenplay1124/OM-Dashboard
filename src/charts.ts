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
	const tooltip = chart.createDiv({ cls: 'om-bar-tooltip' });
	tooltip.setCssProps({ display: 'none' });
	let active: HTMLElement | null = null;

	const hideTooltip = (): void => {
		tooltip.setCssProps({ display: 'none' });
		active = null;
		activeDocument.removeEventListener('pointerdown', onOutside);
		activeDocument.removeEventListener('keydown', onKey);
	};
	const onOutside = (evt: PointerEvent): void => {
		const target = evt.target;
		if (!chart.isConnected || !(target instanceof Node) || !chart.contains(target)) hideTooltip();
	};
	const onKey = (evt: KeyboardEvent): void => {
		if (evt.key === 'Escape') hideTooltip();
	};

	const axis = chart.createDiv({ cls: 'om-bars-axis' });
	const ticks = max >= 2 ? [max, Math.round(max / 2), 0] : [max, 0];
	for (const tick of ticks) {
		axis.createSpan({ text: String(tick) });
	}

	const plot = chart.createDiv({ cls: 'om-bars-plot' });
	for (let month = 0; month < 12; month++) {
		const value = data.months[month] ?? 0;
		const column = plot.createDiv({ cls: 'om-bar-col' });
		const track = column.createDiv({ cls: 'om-bar-track' });
		const bar = track.createDiv({ cls: 'om-bar' });
		bar.style.height = `${(value / max) * 100}%`;
		if (value === 0) bar.addClass('is-empty');
		column.createSpan({ cls: 'om-bar-month', text: monthLabel(lang, month) });
		column.addEventListener('click', () => {
			if (active === column) {
				hideTooltip();
				return;
			}
			hideTooltip();
			active = column;
			const monthText = lang === 'en' ? monthLabel(lang, month) : String(month + 1).padStart(2, '0');
			tooltip.setText(
				t(lang, 'monthlyTooltip')
					.replace('{year}', String(data.year))
					.replace('{month}', monthText)
					.replace('{n}', String(value)),
			);
			tooltip.setCssProps({ display: 'block' });
			const chartRect = chart.getBoundingClientRect();
			const barRect = bar.getBoundingClientRect();
			tooltip.setCssProps({
				left: `${barRect.left - chartRect.left + barRect.width / 2}px`,
				top: `${Math.max(0, barRect.top - chartRect.top - tooltip.offsetHeight - 4)}px`,
			});
			activeDocument.addEventListener('pointerdown', onOutside);
			activeDocument.addEventListener('keydown', onKey);
		});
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
