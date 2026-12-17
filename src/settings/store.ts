import type { PreferenceStorage } from "../anchors/preference";
import type { BlockIdPreference } from "../anchors/types";
import { validateAiBaseUrl } from "../ai/config";
import { resolveVocabularyPath } from "../vocabulary/repository";
import {
  DEFAULT_PLUGIN_SETTINGS,
  type AiProviderId,
  type PluginSettings,
} from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isProvider(value: unknown): value is AiProviderId {
  return value === "deepseek" || value === "openai-compatible";
}

function readPreference(value: unknown): BlockIdPreference {
  return value === "allow" || value === "deny" ? value : "unset";
}

function nonEmptyString(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : fallback;
}

function safeFolder(value: unknown): string {
  if (typeof value !== "string") {
    return DEFAULT_PLUGIN_SETTINGS.vocabularyFolder;
  }
  try {
    return resolveVocabularyPath(
      value,
      DEFAULT_PLUGIN_SETTINGS.vocabularyFile,
    ).folder;
  } catch {
    return DEFAULT_PLUGIN_SETTINGS.vocabularyFolder;
  }
}

function safeFileName(value: unknown): string {
  if (typeof value !== "string") {
    return DEFAULT_PLUGIN_SETTINGS.vocabularyFile;
  }
  try {
    return resolveVocabularyPath(
      DEFAULT_PLUGIN_SETTINGS.vocabularyFolder,
      value,
    ).fileName;
  } catch {
    return DEFAULT_PLUGIN_SETTINGS.vocabularyFile;
  }
}

function readSettings(data: Record<string, unknown>): PluginSettings {
  const provider = isProvider(data.provider)
    ? data.provider
    : DEFAULT_PLUGIN_SETTINGS.provider;
  const rawBaseUrl =
    typeof data.baseUrl === "string" ? data.baseUrl.trim() : "";
  const baseUrlResult = validateAiBaseUrl(rawBaseUrl);
  return {
    provider,
    model: nonEmptyString(data.model, DEFAULT_PLUGIN_SETTINGS.model),
    baseUrl: baseUrlResult.ok ? baseUrlResult.value : "",
    vocabularyFolder: safeFolder(data.vocabularyFolder),
    vocabularyFile: safeFileName(data.vocabularyFile),
    defaultLanguage: nonEmptyString(
      data.defaultLanguage,
      DEFAULT_PLUGIN_SETTINGS.defaultLanguage,
    ),
    autoSave:
      typeof data.autoSave === "boolean"
        ? data.autoSave
        : DEFAULT_PLUGIN_SETTINGS.autoSave,
  };
}

function validatedSettings(
  input: PluginSettings,
): { ok: true; value: PluginSettings } | { ok: false; message: string } {
  if (!isProvider(input.provider)) {
    return { ok: false, message: "AI Provider 不受支持。" };
  }
  const model = input.model.trim();
  if (model.length === 0) {
    return { ok: false, message: "Model 不能为空。" };
  }
  const baseUrl = validateAiBaseUrl(input.baseUrl);
  if (!baseUrl.ok) {
    return baseUrl;
  }
  if (input.provider === "openai-compatible" && baseUrl.value.length === 0) {
    return {
      ok: false,
      message: "使用 OpenAI 兼容 API 时必须填写 Base URL。",
    };
  }
  let paths: { folder: string; fileName: string };
  try {
    paths = resolveVocabularyPath(
      input.vocabularyFolder,
      input.vocabularyFile,
    );
  } catch {
    return {
      ok: false,
      message:
        "生词库路径无效：文件夹和文件名必须是 Vault 内合法的相对路径，文件名以 .md 结尾。",
    };
  }
  const language = input.defaultLanguage.trim();
  if (language.length === 0) {
    return { ok: false, message: "Default Language 不能为空。" };
  }
  if (typeof input.autoSave !== "boolean") {
    return { ok: false, message: "Auto Save 设置无效。" };
  }
  return {
    ok: true,
    value: {
      provider: input.provider,
      model,
      baseUrl: baseUrl.value,
      vocabularyFolder: paths.folder,
      vocabularyFile: paths.fileName,
      defaultLanguage: language,
      autoSave: input.autoSave,
    },
  };
}

/**
 * Owns the single plugin data.json state: settings plus the existing Block ID
 * permission. It preserves unknown future fields and never stores API keys.
 */
export class PluginSettingsStore {
  private data: Record<string, unknown> = {};

  constructor(private readonly storage: PreferenceStorage) {}

  async load(): Promise<void> {
    const loaded = await this.storage.load();
    this.data = isRecord(loaded) ? { ...loaded } : {};
  }

  get value(): BlockIdPreference {
    return readPreference(this.data.blockIdPermission);
  }

  get settings(): PluginSettings {
    return readSettings(this.data);
  }

  async set(decision: "allow" | "deny"): Promise<void> {
    const next = { ...this.data, blockIdPermission: decision };
    await this.storage.save(next);
    this.data = next;
  }

  async reset(): Promise<void> {
    const next = { ...this.data };
    delete next.blockIdPermission;
    await this.storage.save(next);
    this.data = next;
  }

  async update(patch: Partial<PluginSettings>): Promise<PluginSettings> {
    const merged: PluginSettings = { ...this.settings, ...patch };
    const validation = validatedSettings(merged);
    if (!validation.ok) {
      throw new Error(validation.message);
    }
    const next = { ...this.data, ...validation.value };
    await this.storage.save(next);
    this.data = next;
    return validation.value;
  }
}
