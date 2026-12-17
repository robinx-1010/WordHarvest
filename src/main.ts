import { Notice, Plugin } from "obsidian";
import { MockWordProvider } from "./ai/mock-provider";
import { obsidianHttpTransport } from "./ai/obsidian-transport";
import { RemoteWordProvider } from "./ai/remote";
import { aiFailure, type WordProvider } from "./ai/types";
import {
  SourceLinkService,
  type PrepareSourceLinkOptions,
} from "./anchors/source-link-service";
import type {
  BlockIdPreference,
  SourceLinkResult,
} from "./anchors/types";
import {
  captureSelection,
  type SelectionCaptureResult,
  type SelectionSnapshot,
} from "./selection";
import {
  QueryController,
  type QueryViewState,
  type ProviderResolution,
} from "./query";
import { ApiKeyStore } from "./settings/secrets";
import {
  AIVocabularyCollectorSettingTab,
  type ApiKeyStatus,
} from "./settings/settings-tab";
import { PluginSettingsStore } from "./settings/store";
import type {
  AiProviderId,
  PluginSettings,
} from "./settings/types";
import {
  QUERY_VIEW_TYPE,
  VocabularyQueryView,
} from "./ui/query-view";
import { createObsidianVocabularyRepository } from "./vocabulary/obsidian-adapter";
import type { VocabularyRepository } from "./vocabulary/repository";
import type {
  VocabularySaveInput,
  VocabularySaveResult,
} from "./vocabulary/types";

export default class AIVocabularyCollectorPlugin extends Plugin {
  private latestSelectionCapture: SelectionCaptureResult | null = null;
  private settingsStore!: PluginSettingsStore;
  private apiKeyStore!: ApiKeyStore;
  private sourceLinkService!: SourceLinkService;
  private vocabularyRepository!: VocabularyRepository;
  private queryController!: QueryController;
  private queryProviderOverride: WordProvider | null = null;

  override async onload(): Promise<void> {
    this.settingsStore = new PluginSettingsStore({
      load: () => this.loadData(),
      save: (data) => this.saveData(data),
    });
    try {
      await this.settingsStore.load();
    } catch (error) {
      console.error(
        "AI Vocabulary Collector: failed to load plugin settings",
        error,
      );
      new Notice("无法读取插件设置，暂按默认设置处理。");
    }
    this.apiKeyStore = new ApiKeyStore(this.app.secretStorage);
    this.sourceLinkService = new SourceLinkService(
      this.app,
      this.settingsStore,
    );
    const settings = this.settingsStore.settings;
    this.vocabularyRepository = createObsidianVocabularyRepository(this.app, {
      folder: settings.vocabularyFolder,
      fileName: settings.vocabularyFile,
    });
    this.queryController = new QueryController({
      getProvider: () => this.resolveWordProvider(),
      getSettings: () => {
        const current = this.settingsStore.settings;
        return {
          defaultLanguage: current.defaultLanguage,
          autoSave: current.autoSave,
        };
      },
      prepareSourceLink: (snapshot) =>
        this.sourceLinkService.prepare(snapshot, {
          vocabularyPath: this.vocabularyRepository.vocabularyPath,
        }),
      saveVocabulary: (input) => this.vocabularyRepository.save(input),
    });
    this.registerView(
      QUERY_VIEW_TYPE,
      (leaf) => new VocabularyQueryView(leaf, this.queryController),
    );

    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu, editor, info) => {
        const capture = captureSelection(editor, info.file);
        this.latestSelectionCapture = capture;
        menu.addItem((item) => {
          item
            .setTitle("AI 查词")
            .setIcon("book-open")
            .onClick(() => {
              void this.startWordQuery(capture);
            });
        });
      }),
    );
    this.addSettingTab(new AIVocabularyCollectorSettingTab(this.app, this));
    new Notice("AI Vocabulary Collector 开发骨架已加载");
  }

  override onunload(): void {
    this.queryProviderOverride = null;
    this.queryController?.reset();
    this.app.workspace.detachLeavesOfType(QUERY_VIEW_TYPE);
  }

  getLatestSelectionCapture(): SelectionCaptureResult | null {
    return this.latestSelectionCapture;
  }

  getBlockIdPreference(): BlockIdPreference {
    return this.settingsStore?.value ?? "unset";
  }

  async resetBlockIdPreference(): Promise<void> {
    await this.settingsStore.reset();
  }

  getSettings(): PluginSettings {
    return { ...this.settingsStore.settings };
  }

  async updateSettings(
    patch: Partial<PluginSettings>,
  ): Promise<PluginSettings> {
    const saved = await this.settingsStore.update(patch);
    this.vocabularyRepository = createObsidianVocabularyRepository(this.app, {
      folder: saved.vocabularyFolder,
      fileName: saved.vocabularyFile,
    });
    return { ...saved };
  }

  getApiKeyStatus(provider: AiProviderId): ApiKeyStatus {
    return {
      configured: this.apiKeyStore.has(provider),
      masked: this.apiKeyStore.masked(provider),
    };
  }

  saveApiKey(provider: AiProviderId, key: string): void {
    this.apiKeyStore.set(provider, key);
  }

  clearApiKey(provider: AiProviderId): void {
    this.apiKeyStore.clear(provider);
  }

  /**
   * Test-only override used by the isolated mock-data acceptance harness.
   * It is not exposed in settings and never calls a real model.
   */
  setMockProviderForTesting(
    options: { delayMs?: number } | null = {},
  ): void {
    this.queryProviderOverride =
      options === null ? null : new MockWordProvider(options);
  }

  getQueryState(): QueryViewState {
    return this.queryController.state;
  }

  async startWordQuery(capture: SelectionCaptureResult): Promise<void> {
    let run: Promise<void>;
    if (capture.ok) {
      run = this.queryController.start(capture.value);
    } else {
      this.queryController.showCaptureError(capture.error);
      run = Promise.resolve();
    }
    await this.revealQueryView();
    await run;
  }

  private async revealQueryView(): Promise<void> {
    const workspace = this.app.workspace;
    let leaf = workspace.getLeavesOfType(QUERY_VIEW_TYPE)[0] ?? null;
    if (!leaf) {
      leaf = workspace.getRightLeaf(false);
      if (!leaf) {
        new Notice("无法打开右侧 AI 查词面板。");
        return;
      }
      await leaf.setViewState({ type: QUERY_VIEW_TYPE, active: true });
    } else if (leaf.isDeferred) {
      await leaf.loadIfDeferred();
    }
    await workspace.revealLeaf(leaf);
  }

  private resolveWordProvider(): ProviderResolution {
    if (this.queryProviderOverride) {
      return { ok: true, value: this.queryProviderOverride };
    }
    const settings = this.settingsStore.settings;
    const apiKey = this.apiKeyStore.get(settings.provider);
    if (!apiKey) {
      return aiFailure(
        "MISSING_API_KEY",
        "尚未配置 API Key。请打开 设置 → 第三方插件 → AI Vocabulary Collector 填写。",
      );
    }
    return {
      ok: true,
      value: new RemoteWordProvider({
        config: {
          provider: settings.provider,
          apiKey,
          model: settings.model,
          baseUrl: settings.baseUrl,
        },
        transport: obsidianHttpTransport,
      }),
    };
  }

  async prepareSourceLink(
    snapshot: SelectionSnapshot,
    options: PrepareSourceLinkOptions = {},
  ): Promise<SourceLinkResult> {
    return this.sourceLinkService.prepare(snapshot, options);
  }

  getVocabularyPath(): string {
    return this.vocabularyRepository.vocabularyPath;
  }

  async saveVocabularyEntry(
    input: VocabularySaveInput,
  ): Promise<VocabularySaveResult> {
    return this.vocabularyRepository.save(input);
  }
}
