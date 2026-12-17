import { Notice, Plugin, PluginSettingTab, type App } from "obsidian";

export default class AIVocabularyCollectorPlugin extends Plugin {
  override async onload(): Promise<void> {
    this.addSettingTab(new AIVocabularyCollectorSettingTab(this.app, this));
    new Notice("AI Vocabulary Collector 开发骨架已加载");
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
