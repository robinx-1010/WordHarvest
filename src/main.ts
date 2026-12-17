import { Notice, Plugin, PluginSettingTab, type App } from "obsidian";
import {
  captureSelection,
  type SelectionCaptureResult,
} from "./selection";

export default class AIVocabularyCollectorPlugin extends Plugin {
  private latestSelectionCapture: SelectionCaptureResult | null = null;

  override async onload(): Promise<void> {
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
}

class AIVocabularyCollectorSettingTab extends PluginSettingTab {
  constructor(app: App, plugin: AIVocabularyCollectorPlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "AI Vocabulary Collector" });
    containerEl.createEl("p", {
      text: "开发骨架已加载。AI 模型、查词面板和生词库设置将在后续步骤接入。",
      cls: "aiv-skeleton-note",
    });
  }
}
