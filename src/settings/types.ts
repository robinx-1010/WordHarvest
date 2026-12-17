export type AiProviderId = "deepseek" | "openai-compatible";

export interface PluginSettings {
  provider: AiProviderId;
  model: string;
  /** Empty for the fixed official DeepSeek endpoint. Required for compatibility APIs. */
  baseUrl: string;
  vocabularyFolder: string;
  vocabularyFile: string;
  defaultLanguage: string;
  autoSave: boolean;
}

export const DEFAULT_PLUGIN_SETTINGS: Readonly<PluginSettings> = {
  provider: "deepseek",
  model: "deepseek-flash",
  baseUrl: "",
  vocabularyFolder: "AI Vocabulary",
  vocabularyFile: "Vocabulary.md",
  defaultLanguage: "zh-CN",
  autoSave: false,
};

export const AI_PROVIDER_LABELS: Record<AiProviderId, string> = {
  deepseek: "DeepSeek 官方 API（默认）",
  "openai-compatible": "OpenAI 兼容 API",
};
