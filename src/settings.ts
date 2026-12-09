import { LanguageSetting } from './i18n';

export type BackgroundEffect = 'none' | 'snow' | 'sakura';

export interface RssFeedSetting {
	title: string;
	url: string;
}

export const RSS_CARD_COUNT = 3;

export interface OMDashboardSettings {
	notesRoot: string;
	headerBackground: string;
	backgroundEffect: BackgroundEffect;
	openOnStartup: boolean;
	language: LanguageSetting;
	nickname: string;
	rssFeeds: RssFeedSetting[];
}

export function normalizeBackgroundEffect(value: unknown): BackgroundEffect {
	if (value === 'snow' || value === 'sakura') return value;
	return 'none';
}

export function normalizeRssFeeds(feeds?: ReadonlyArray<Partial<RssFeedSetting>>): RssFeedSetting[] {
	return Array.from({ length: RSS_CARD_COUNT }, (_, index) => ({
		title: typeof feeds?.[index]?.title === 'string' ? feeds[index].title : '',
		url: typeof feeds?.[index]?.url === 'string' ? feeds[index].url : '',
	}));
}

export const DEFAULT_SETTINGS: OMDashboardSettings = {
	notesRoot: '',
	headerBackground: '',
	backgroundEffect: 'none',
	openOnStartup: true,
	language: 'auto',
	nickname: '',
	rssFeeds: normalizeRssFeeds(),
};
