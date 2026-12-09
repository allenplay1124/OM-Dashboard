import { LanguageSetting } from './i18n';

export interface RssFeedSetting {
	title: string;
	url: string;
}

export const RSS_CARD_COUNT = 3;

export interface OMDashboardSettings {
	notesRoot: string;
	headerBackground: string;
	openOnStartup: boolean;
	language: LanguageSetting;
	nickname: string;
	rssFeeds: RssFeedSetting[];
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
	openOnStartup: true,
	language: 'auto',
	nickname: '',
	rssFeeds: normalizeRssFeeds(),
};
