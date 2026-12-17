import {
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
  type App,
} from "obsidian";
import { BlockIdPreferenceStore } from "./anchors/preference";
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
import { createObsidianVocabularyRepository } from "./vocabulary/obsidian-adapter";
import type { VocabularyRepository } from "./vocabulary/repository";
import type {
  VocabularySaveInput,
  VocabularySaveResult,
} from "./vocabulary/types";

export default class AIVocabularyCollectorPlugin extends Plugin {
  private latestSelectionCapture: SelectionCaptureResult | null = null;
  private preferenceStore!: BlockIdPreferenceStore;
  private sourceLinkService!: SourceLinkService;
  private vocabularyRepository!: VocabularyRepository;

  override async onload(): Promise<void> {
    this.preferenceStore = new BlockIdPreferenceStore({
      load: () => this.loadData(),
      save: (data) => this.saveData(data),
    });
    try {
      await this.preferenceStore.load();
    } catch (error) {
      console.error(
        "AI Vocabulary Collector: failed to load Block ID preference",
        error,
      );
      new Notice("无法读取 Block ID 添加偏好，暂按未设置处理。");
    }
    this.sourceLinkService = new SourceLinkService(
      this.app,
      this.preferenceStore,
    );
    this.vocabularyRepository = createObsidianVocabularyRepository(this.app);

    this.registerEvent(
      this.app.workspace.on("editor-menu", (_menu, editor, info) => {
        this.latestSelectionCapture = captureSelection(editor, info.file);
      }),
    );
    this.addSettingTab(new AIVocabularyCollectorSettingTab(this.app, this));
    new Notice("AI Vocabulary Collector 开发骨架已加载");
  }

  getLatestSelectionCapture(): SelectionCaptureResult | null {
    return this.latestSelectionCapture;
  }

  getBlockIdPreference(): BlockIdPreference {
    return this.preferenceStore?.value ?? "unset";
  }

  async resetBlockIdPreference(): Promise<void> {
    await this.preferenceStore.reset();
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

class AIVocabularyCollectorSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private readonly collectorPlugin: AIVocabularyCollectorPlugin,
  ) {
    super(app, collectorPlugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "AI Vocabulary Collector" });
    containerEl.createEl("p", {
      text: "当前已接入选区上下文读取、Block ID 定位与授权，以及 Markdown 生词库保存。AI 模型、查词面板和完整设置将在后续步骤接入。",
      cls: "aiv-skeleton-note",
    });

    const preference = this.collectorPlugin.getBlockIdPreference();
    const preferenceLabel =
      preference === "allow"
        ? "已允许：以后普通段落默认追加 Block ID，不再询问"
        : preference === "deny"
          ? "不允许：普通段落不会自动添加 Block ID"
          : "尚未选择：下次需要添加 Block ID 时会询问";

    new Setting(containerEl)
      .setName("普通段落 Block ID 偏好")
      .setDesc(
        `${preferenceLabel}。仅影响没有 Block ID 的普通段落；列表、表格、引用、标题和代码块等不会自动修改。重置后，下次需要时才会重新询问。`,
      )
      .addButton((button) => {
        button
          .setButtonText("重置为首次询问")
          .setDisabled(preference === "unset")
          .onClick(async () => {
            try {
              await this.collectorPlugin.resetBlockIdPreference();
              new Notice("已重置 Block ID 添加偏好；下次需要时会重新询问。");
              this.display();
            } catch (error) {
              console.error(
                "AI Vocabulary Collector: failed to reset Block ID preference",
                error,
              );
              new Notice("重置失败，无法保存插件状态。");
            }
          });
      });
  }
}
