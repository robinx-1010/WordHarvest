import {
  Notice,
  PluginSettingTab,
  Setting,
  type App,
  type Plugin,
} from "obsidian";
import type { BlockIdPreference } from "../anchors/types";
import {
  AI_PROVIDER_LABELS,
  DEFAULT_PLUGIN_SETTINGS,
  type AiProviderId,
  type PluginSettings,
} from "./types";

export interface ApiKeyStatus {
  configured: boolean;
  masked: string;
}

export interface SettingsController {
  getSettings(): PluginSettings;
  updateSettings(patch: Partial<PluginSettings>): Promise<PluginSettings>;
  getApiKeyStatus(provider: AiProviderId): ApiKeyStatus;
  saveApiKey(provider: AiProviderId, key: string): void;
  clearApiKey(provider: AiProviderId): void;
  getBlockIdPreference(): BlockIdPreference;
  resetBlockIdPreference(): Promise<void>;
}

export class AIVocabularyCollectorSettingTab extends PluginSettingTab {
  private draft: PluginSettings | null = null;

  constructor(
    app: App,
    private readonly controller: Plugin & SettingsController,
  ) {
    super(app, controller);
  }

  override hide(): void {
    this.draft = null;
    super.hide();
  }

  display(): void {
    const saved = this.controller.getSettings();
    if (!this.draft) {
      this.draft = { ...saved };
    }
    const draft = this.draft;
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl("h2", { text: "AI Vocabulary Collector" });
    containerEl.createEl("p", {
      text: "这里配置 AI 模型和生词库位置。AI 查词结果和保存操作将在查询面板中使用这些设置。",
      cls: "aiv-skeleton-note",
    });

    this.renderModelSettings(containerEl, draft);
    this.renderVocabularySettings(containerEl, draft);
    this.renderGeneralSettings(containerEl, draft);
    this.renderBlockIdPreference(containerEl);
    this.renderSaveRow(containerEl, draft);
  }

  private renderModelSettings(containerEl: HTMLElement, draft: PluginSettings): void {
    containerEl.createEl("h3", { text: "AI 模型" });

    new Setting(containerEl)
      .setName("AI Provider")
      .setDesc("默认使用 DeepSeek 官方 API，也可以选择 OpenAI 兼容的接口。")
      .addDropdown((dropdown) => {
        dropdown
          .addOptions({
            deepseek: AI_PROVIDER_LABELS.deepseek,
            "openai-compatible": AI_PROVIDER_LABELS["openai-compatible"],
          })
          .setValue(draft.provider)
          .onChange((value) => {
            draft.provider = value as AiProviderId;
            this.display();
          });
      });

    new Setting(containerEl)
      .setName("Model")
      .setDesc("模型名称，例如 DeepSeek 的 deepseek-flash。请使用你的服务商支持的模型名。")
      .addText((text) => {
        text
          .setPlaceholder(DEFAULT_PLUGIN_SETTINGS.model)
          .setValue(draft.model)
          .onChange((value) => {
            draft.model = value;
          });
      });

    new Setting(containerEl)
      .setName("Base URL")
      .setDesc(
        "仅 OpenAI 兼容 API 使用，例如 https://example.com/v1 或本机模拟服务 http://127.0.0.1:8787/v1。DeepSeek 固定使用官方 https://api.deepseek.com。远端必须 HTTPS，只有本机回环地址可用 HTTP。",
      )
      .addText((text) => {
        text
          .setPlaceholder("OpenAI 兼容服务的 Base URL")
          .setValue(draft.baseUrl)
          .onChange((value) => {
            draft.baseUrl = value;
          });
      });

    const provider = draft.provider;
    const status = this.controller.getApiKeyStatus(provider);
    const label = AI_PROVIDER_LABELS[provider];
    let keyInput: { getValue(): string; setValue(value: string): void } | null =
      null;
    new Setting(containerEl)
      .setName("API Key")
      .setDesc(
        `${label}：${status.configured ? `已配置（${status.masked}）` : "未配置"}。密钥只保存在 Obsidian SecretStorage，不会写入 data.json、Markdown 或日志。`,
      )
      .addText((text) => {
        text.inputEl.type = "password";
        text.inputEl.autocomplete = "off";
        text.inputEl.spellcheck = false;
        text.setPlaceholder(status.configured ? "输入新密钥以替换" : "输入 API Key");
        keyInput = text;
      })
      .addButton((button) => {
        button
          .setButtonText(status.configured ? "替换密钥" : "保存密钥")
          .setCta()
          .onClick(() => {
            try {
              this.controller.saveApiKey(provider, keyInput?.getValue() ?? "");
              keyInput?.setValue("");
              new Notice("API Key 已保存到 SecretStorage。");
              this.display();
            } catch (error) {
              new Notice(
                error instanceof Error ? error.message : "无法保存 API Key。",
              );
            }
          });
      })
      .addButton((button) => {
        button
          .setButtonText("清除密钥")
          .setDisabled(!status.configured)
          .onClick(() => {
            this.controller.clearApiKey(provider);
            new Notice("已清除 API Key。");
            this.display();
          });
      });
  }

  private renderVocabularySettings(
    containerEl: HTMLElement,
    draft: PluginSettings,
  ): void {
    containerEl.createEl("h3", { text: "生词库" });
    new Setting(containerEl)
      .setName("Vocabulary Folder")
      .setDesc("Vault 内的相对文件夹，默认 AI Vocabulary。第一次有效保存时才会创建。")
      .addText((text) => {
        text.setValue(draft.vocabularyFolder).onChange((value) => {
          draft.vocabularyFolder = value;
        });
      });
    new Setting(containerEl)
      .setName("Vocabulary File")
      .setDesc("生词 Markdown 文件名，默认 Vocabulary.md。")
      .addText((text) => {
        text.setValue(draft.vocabularyFile).onChange((value) => {
          draft.vocabularyFile = value;
        });
      });
  }

  private renderGeneralSettings(
    containerEl: HTMLElement,
    draft: PluginSettings,
  ): void {
    containerEl.createEl("h3", { text: "解释与保存" });
    new Setting(containerEl)
      .setName("Default Language")
      .setDesc("默认解释语言，默认 zh-CN。此值会随查词请求发送给模型。")
      .addText((text) => {
        text.setValue(draft.defaultLanguage).onChange((value) => {
          draft.defaultLanguage = value;
        });
      });
    new Setting(containerEl)
      .setName("Auto Save")
      .setDesc(
        "默认关闭，必须由你点击 Save。打开代表你预先同意自动保存成功且校验通过的结果；API 失败、格式错误或定位不明确时不会自动保存。",
      )
      .addToggle((toggle) => {
        toggle.setValue(draft.autoSave).onChange((value) => {
          draft.autoSave = value;
        });
      });
  }

  private renderBlockIdPreference(containerEl: HTMLElement): void {
    const preference = this.controller.getBlockIdPreference();
    const preferenceLabel =
      preference === "allow"
        ? "已允许：以后普通段落默认追加 Block ID，不再询问"
        : preference === "deny"
          ? "不允许：普通段落不会自动添加 Block ID"
          : "尚未选择：下次需要添加 Block ID 时会询问";
    containerEl.createEl("h3", { text: "原文定位" });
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
              await this.controller.resetBlockIdPreference();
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

  private renderSaveRow(containerEl: HTMLElement, draft: PluginSettings): void {
    new Setting(containerEl)
      .setName("保存设置")
      .setDesc("保存 AI 与生词库设置。API Key 使用独立按钮立即保存到 SecretStorage。")
      .addButton((button) => {
        button
          .setButtonText("撤销未保存修改")
          .onClick(() => {
            this.draft = null;
            this.display();
          });
      })
      .addButton((button) => {
        button
          .setButtonText("保存设置")
          .setCta()
          .onClick(async () => {
            try {
              await this.controller.updateSettings({ ...draft });
              this.draft = null;
              new Notice("设置已保存。");
              this.display();
            } catch (error) {
              new Notice(
                error instanceof Error ? error.message : "设置保存失败。",
              );
            }
          });
      });
  }
}
