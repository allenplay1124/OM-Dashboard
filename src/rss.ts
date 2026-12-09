import { requestUrl } from 'obsidian';
import { Lang, t } from './i18n';
import { RssFeedSetting } from './settings';

export interface RssItem {
	title: string;
	link: string;
	date: string;
}

export interface RssFeedData {
	title: string;
	items: RssItem[];
}

const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_ITEMS = 10;

const feedCache = new Map<string, { data: RssFeedData; fetchedAt: number }>();
const inflightRequests = new Map<string, Promise<RssFeedData>>();

export function normalizeHttpUrl(raw: string, base?: string): string | null {
	const trimmed = raw.trim();
	if (!trimmed) return null;
	try {
		const parsed = new URL(trimmed, base);
		if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
		return parsed.toString();
	} catch {
		return null;
	}
}

function childText(parent: Element, tagNames: string[]): string {
	for (const name of tagNames) {
		for (const child of Array.from(parent.children)) {
			if (child.localName === name || child.tagName === name) {
				const text = child.textContent?.trim();
				if (text) return text;
			}
		}
	}
	return '';
}

function extractItemLink(entry: Element, baseUrl?: string): string {
	const links = Array.from(entry.children).filter((child) => child.localName === 'link');
	const alternate =
		links.find((el) => {
			const rel = el.getAttribute('rel');
			return !rel || rel === 'alternate';
		}) ?? links[0];
	if (!alternate) return '';
	const raw = alternate.getAttribute('href') ?? alternate.textContent ?? '';
	return normalizeHttpUrl(raw, baseUrl) ?? '';
}

function formatRssDate(raw: string): string {
	if (!raw) return '';
	const ts = Date.parse(raw);
	if (!Number.isNaN(ts)) {
		return new Date(ts).toISOString().slice(0, 10);
	}
	return raw.slice(0, 10);
}

export function parseRssXml(xmlText: string, baseUrl?: string, limit = MAX_ITEMS): RssFeedData {
	const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
	if (doc.getElementsByTagName('parsererror').length > 0) {
		throw new Error('Invalid XML');
	}

	const channel = doc.getElementsByTagName('channel')[0];
	const feedEl = doc.getElementsByTagName('feed')[0];
	const feedTitle = channel
		? childText(channel, ['title'])
		: feedEl
			? childText(feedEl, ['title'])
			: '';

	const rssNodes = Array.from(doc.getElementsByTagName('item'));
	const entries = rssNodes.length > 0 ? rssNodes : Array.from(doc.getElementsByTagName('entry'));
	const items: RssItem[] = [];

	for (const entry of entries) {
		if (items.length >= limit) break;
		const title = childText(entry, ['title']);
		const link = extractItemLink(entry, baseUrl);
		if (!title && !link) continue;
		const date = formatRssDate(childText(entry, ['pubDate', 'published', 'updated', 'date']));
		items.push({ title: title || link, link, date });
	}

	return { title: feedTitle, items };
}

async function fetchRssFeed(url: string): Promise<RssFeedData> {
	const cached = feedCache.get(url);
	if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
		return cached.data;
	}

	const existing = inflightRequests.get(url);
	if (existing) return existing;

	const pending = (async () => {
		try {
			const response = await requestUrl({ url });
			const data = parseRssXml(response.text, url);
			feedCache.set(url, { data, fetchedAt: Date.now() });
			return data;
		} finally {
			inflightRequests.delete(url);
		}
	})();

	inflightRequests.set(url, pending);
	return pending;
}

function renderRssItems(
	card: HTMLElement,
	titleText: string,
	items: RssItem[],
	lang: Lang,
): void {
	card.empty();
	card.createDiv({ cls: 'om-card-title', text: titleText });

	if (!items.length) {
		card.createDiv({ cls: 'om-card-empty', text: t(lang, 'rssNoItems') });
		return;
	}

	const list = card.createDiv({ cls: 'om-recent-list' });
	for (const item of items) {
		const row = item.link
			? list.createEl('a', {
					cls: 'om-rss-item',
					attr: {
						href: item.link,
						target: '_blank',
						rel: 'noopener noreferrer',
						title: item.title,
					},
				})
			: list.createDiv({ cls: 'om-rss-item om-rss-item-static' });
		row.createDiv({ cls: 'om-rss-title', text: item.title });
		if (item.date) row.createDiv({ cls: 'om-rss-meta', text: item.date });
	}
}

export function renderRssCard(
	card: HTMLElement,
	feed: RssFeedSetting,
	index: number,
	lang: Lang,
): void {
	const defaultTitle = t(lang, 'rssDefaultTitle').replace('{n}', String(index + 1));
	const configuredTitle = feed.title.trim();
	const rawUrl = feed.url.trim();

	card.createDiv({ cls: 'om-card-title', text: configuredTitle || defaultTitle });

	if (!rawUrl) {
		card.createDiv({ cls: 'om-card-empty', text: t(lang, 'rssEmptyUrl') });
		return;
	}

	const safeUrl = normalizeHttpUrl(rawUrl);
	if (!safeUrl) {
		card.createDiv({ cls: 'om-card-empty', text: t(lang, 'rssInvalidUrl') });
		return;
	}

	const cached = feedCache.get(safeUrl);
	if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
		renderRssItems(card, configuredTitle || cached.data.title || defaultTitle, cached.data.items, lang);
		return;
	}

	card.createDiv({ cls: 'om-card-empty', text: t(lang, 'rssLoading') });
	void fetchRssFeed(safeUrl)
		.then((data) => {
			if (!card.isConnected) return;
			renderRssItems(card, configuredTitle || data.title || defaultTitle, data.items, lang);
		})
		.catch(() => {
			if (!card.isConnected) return;
			card.empty();
			card.createDiv({ cls: 'om-card-title', text: configuredTitle || defaultTitle });
			card.createDiv({ cls: 'om-card-empty', text: t(lang, 'rssLoadFailed') });
		});
}
