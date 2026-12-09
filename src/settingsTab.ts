import {
	App,
	Notice,
	normalizePath,
	Plugin,
	PluginSettingTab,
	Setting,
	TFolder,
} from 'obsidian';
import { LANGUAGE_OPTIONS, resolveLanguage, t } from './i18n';
import { normalizeBackgroundEffect, normalizeRssFeeds, OMDashboardSettings } from './settings';

interface DashboardPlugin extends Plugin {
	settings: OMDashboardSettings;
	saveSettings(): Promise<void>;
	rebuildViews(): void;
}

export class OMDashboardSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private readonly plugin: DashboardPlugin,
	) {
		super(app, plugin);
	}

	/* Obsidian 1.13+ renders this instead of display(); keep both in sync. */
	getSettingDefinitions() {
		const lang = resolveLanguage(this.plugin.settings.language);
		const saveAndRebuild = async () => {
			await this.plugin.saveSettings();
			this.plugin.rebuildViews();
		};
		return [
			{
				type: 'group' as const,
				heading: t(lang, 'settingsHeading'),
				items: [
					{
						name: t(lang, 'language'),
						desc: t(lang, 'languageDesc'),
						render: (setting: Setting) => {
							setting.addDropdown((dropdown) =>
								dropdown
									.addOptions(Object.fromEntries(LANGUAGE_OPTIONS.map((o) => [o.value, o.label])))
									.setValue(this.plugin.settings.language)
									.onChange(async (value) => {
										this.plugin.settings.language = value as OMDashboardSettings['language'];
										await saveAndRebuild();
										this.refreshTab();
									}),
							);
						},
					},
					{
						name: t(lang, 'nickname'),
						desc: t(lang, 'nicknameDesc'),
						render: (setting: Setting) => {
							setting.addText((text) =>
								text.setValue(this.plugin.settings.nickname).onChange(async (value) => {
									this.plugin.settings.nickname = value.trim();
									await saveAndRebuild();
								}),
							);
						},
					},
					{
						name: t(lang, 'notesRoot'),
						desc: t(lang, 'notesRootDesc'),
						render: (setting: Setting) => {
							setting.addText((text) =>
								text
									.setPlaceholder(t(lang, 'notesRootPlaceholder'))
									.setValue(this.plugin.settings.notesRoot)
									.onChange(async (value) => {
										this.plugin.settings.notesRoot = value.trim();
										await saveAndRebuild();
									}),
							);
						},
					},
					{
						name: t(lang, 'headerBackground'),
						desc: t(lang, 'headerBackgroundDesc'),
						render: (setting: Setting) => {
							setting.addText((text) =>
								text
									.setPlaceholder('附件/om-dashboard/banner.jpg')
									.setValue(this.plugin.settings.headerBackground)
									.onChange(async (value) => {
										this.plugin.settings.headerBackground = value.trim();
										await saveAndRebuild();
									}),
							);
						},
					},
					{
						name: t(lang, 'uploadHint'),
						render: (setting: Setting) => this.mountUploader(setting.settingEl, lang),
					},
					{
						name: t(lang, 'backgroundEffect'),
						desc: t(lang, 'backgroundEffectDesc'),
						render: (setting: Setting) => this.mountBackgroundEffectDropdown(setting, lang),
					},
					{
						name: t(lang, 'openOnStartup'),
						desc: t(lang, 'openOnStartupDesc'),
						render: (setting: Setting) => {
							setting.addToggle((toggle) =>
								toggle.setValue(this.plugin.settings.openOnStartup).onChange(async (value) => {
									this.plugin.settings.openOnStartup = value;
									await this.plugin.saveSettings();
								}),
							);
						},
					},
					{
						name: t(lang, 'dependentPlugins'),
						action: () => window.open('https://community.obsidian.md/plugins/project-manager', '_blank'),
					},
				],
			},
			{
				type: 'group' as const,
				heading: t(lang, 'rssSettingsHeading'),
				items: this.getRssSettingItems(lang),
			},
		];
	}

	display(): void {
		this.containerEl.empty();
		const lang = resolveLanguage(this.plugin.settings.language);
		new Setting(this.containerEl).setName(t(lang, 'settingsHeading')).setHeading();

		new Setting(this.containerEl)
			.setName(t(lang, 'language'))
			.setDesc(t(lang, 'languageDesc'))
			.addDropdown((dropdown) =>
				dropdown
					.addOptions(Object.fromEntries(LANGUAGE_OPTIONS.map((o) => [o.value, o.label])))
					.setValue(this.plugin.settings.language)
					.onChange(async (value) => {
						this.plugin.settings.language = value as OMDashboardSettings['language'];
						await this.plugin.saveSettings();
						this.plugin.rebuildViews();
						this.display();
					}),
			);

		new Setting(this.containerEl)
			.setName(t(lang, 'nickname'))
			.setDesc(t(lang, 'nicknameDesc'))
			.addText((text) =>
				text
					.setValue(this.plugin.settings.nickname)
					.onChange(async (value) => {
						this.plugin.settings.nickname = value.trim();
						await this.plugin.saveSettings();
						this.plugin.rebuildViews();
					}),
			);

		new Setting(this.containerEl)
			.setName(t(lang, 'notesRoot'))
			.setDesc(t(lang, 'notesRootDesc'))
			.addText((text) =>
				text
					.setPlaceholder(t(lang, 'notesRootPlaceholder'))
					.setValue(this.plugin.settings.notesRoot)
					.onChange(async (value) => {
						this.plugin.settings.notesRoot = value.trim();
						await this.plugin.saveSettings();
						this.plugin.rebuildViews();
					}),
			);

		new Setting(this.containerEl)
			.setName(t(lang, 'headerBackground'))
			.setDesc(t(lang, 'headerBackgroundDesc'))
			.addText((text) =>
				text
					.setPlaceholder('附件/om-dashboard/banner.jpg')
					.setValue(this.plugin.settings.headerBackground)
					.onChange(async (value) => {
						this.plugin.settings.headerBackground = value.trim();
						await this.plugin.saveSettings();
						this.plugin.rebuildViews();
					}),
			);

		this.mountUploader(this.containerEl, lang);

		const effectSetting = new Setting(this.containerEl)
			.setName(t(lang, 'backgroundEffect'))
			.setDesc(t(lang, 'backgroundEffectDesc'));
		this.mountBackgroundEffectDropdown(effectSetting, lang);

		new Setting(this.containerEl)
			.setName(t(lang, 'openOnStartup'))
			.setDesc(t(lang, 'openOnStartupDesc'))
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.openOnStartup).onChange(async (value) => {
					this.plugin.settings.openOnStartup = value;
					await this.plugin.saveSettings();
				}),
			);

		new Setting(this.containerEl)
			.setName(t(lang, 'dependentPlugins'))
			.addButton((btn) =>
				btn
					.setButtonText('Dotpm')
					.setCta()
					.onClick(() => {
						window.open('https://community.obsidian.md/plugins/project-manager', '_blank');
					}),
			);

		new Setting(this.containerEl).setName(t(lang, 'rssSettingsHeading')).setHeading();
		for (const item of this.getRssSettingItems(lang)) {
			const setting = new Setting(this.containerEl).setName(item.name);
			item.render(setting);
		}
	}

	private mountBackgroundEffectDropdown(
		setting: Setting,
		lang: ReturnType<typeof resolveLanguage>,
	): void {
		setting.addDropdown((dropdown) =>
			dropdown
				.addOptions({
					none: t(lang, 'backgroundEffectNone'),
					snow: t(lang, 'backgroundEffectSnow'),
					sakura: t(lang, 'backgroundEffectSakura'),
				})
				.setValue(normalizeBackgroundEffect(this.plugin.settings.backgroundEffect))
				.onChange(async (value) => {
					this.plugin.settings.backgroundEffect = normalizeBackgroundEffect(value);
					await this.plugin.saveSettings();
					this.plugin.rebuildViews();
				}),
		);
	}

	private getRssSettingItems(lang: ReturnType<typeof resolveLanguage>) {
		const feeds = normalizeRssFeeds(this.plugin.settings.rssFeeds);
		this.plugin.settings.rssFeeds = feeds;
		const saveAndRebuild = async () => {
			await this.plugin.saveSettings();
			this.plugin.rebuildViews();
		};
		return feeds.flatMap((feed, index) => {
			const num = String(index + 1);
			return [
				{
					name: t(lang, 'rssCardTitle').replace('{n}', num),
					render: (setting: Setting) => {
						setting.addText((text) =>
							text
								.setPlaceholder(t(lang, 'rssCardTitlePlaceholder'))
								.setValue(feed.title)
								.onChange(async (value) => {
									feed.title = value.trim();
									await saveAndRebuild();
								}),
						);
					},
				},
				{
					name: t(lang, 'rssCardUrl').replace('{n}', num),
					render: (setting: Setting) => {
						setting.addText((text) =>
							text
								.setPlaceholder(t(lang, 'rssCardUrlPlaceholder'))
								.setValue(feed.url)
								.onChange(async (value) => {
									feed.url = value.trim();
									await saveAndRebuild();
								}),
						);
					},
				},
			];
		});
	}

	private mountUploader(host: HTMLElement, lang: ReturnType<typeof resolveLanguage>): void {
		const uploader = host.createDiv({ cls: 'om-upload' });
		uploader.createSpan({ text: t(lang, 'uploadHint') });
		const input = uploader.createEl('input', {
			type: 'file',
			attr: { accept: 'image/*' },
		});
		input.addEventListener('change', () => {
			const file = input.files?.[0];
			if (file) void this.upload(file);
		});
		uploader.addEventListener('dragover', (event) => event.preventDefault());
		uploader.addEventListener('drop', (event) => {
			event.preventDefault();
			const file = event.dataTransfer?.files[0];
			if (file) void this.upload(file);
		});
	}

	private refreshTab(): void {
		const tab = this as unknown as { update?: () => void };
		if (tab.update) tab.update();
		else this.display();
	}

	private async upload(file: File): Promise<void> {
		const folderPath = normalizePath('附件/OM Dashboard');
		await this.ensureFolder(folderPath);
		const ext = file.name.includes('.') ? `.${file.name.split('.').pop()}` : '.png';
		const base = normalizePath(`${folderPath}/banner`);
		let path = `${base}${ext}`;
		let index = 1;
		while (this.app.vault.getAbstractFileByPath(path)) {
			path = `${base}-${index}${ext}`;
			index += 1;
		}
		try {
			await this.app.vault.createBinary(path, await file.arrayBuffer());
			this.plugin.settings.headerBackground = path;
			await this.plugin.saveSettings();
			this.plugin.rebuildViews();
			new Notice(t(resolveLanguage(this.plugin.settings.language), 'headerUpdated'));
			this.refreshTab();
		} catch (error) {
			new Notice(`${t(resolveLanguage(this.plugin.settings.language), 'uploadFailed')}${String(error)}`);
		}
	}

	private async ensureFolder(path: string): Promise<void> {
		const parts = path.split('/');
		let current = '';
		for (const part of parts) {
			current = current ? `${current}/${part}` : part;
			if (this.app.vault.getAbstractFileByPath(current) instanceof TFolder) continue;
			try {
				await this.app.vault.createFolder(current);
			} catch (error) {
				new Notice(`${t(resolveLanguage(this.plugin.settings.language), 'cannotCreateFolder')}${current}：${String(error)}`);
			}
		}
	}
}
