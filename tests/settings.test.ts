import { describe, expect, it } from "vitest";
import type { PreferenceStorage } from "../src/anchors/preference";
import { PluginSettingsStore } from "../src/settings/store";
import {
  DEFAULT_PLUGIN_SETTINGS,
  type PluginSettings,
} from "../src/settings/types";

class MemorySettingsStorage implements PreferenceStorage {
  value: unknown = null;
  saves = 0;
  failSave = false;

  async load(): Promise<unknown> {
    return structuredClone(this.value);
  }

  async save(data: unknown): Promise<void> {
    if (this.failSave) {
      throw new Error("simulated data.json failure");
    }
    this.saves += 1;
    this.value = structuredClone(data);
  }
}

describe("plugin settings defaults and persistence", () => {
  it("uses the approved defaults, including Auto Save off", async () => {
    const storage = new MemorySettingsStorage();
    const store = new PluginSettingsStore(storage);
    await store.load();
    expect(store.settings).toEqual(DEFAULT_PLUGIN_SETTINGS);
    expect(store.settings.autoSave).toBe(false);
    expect(storage.saves).toBe(0);
  });

  it("migrates the old blockIdPermission-only data and preserves future fields", async () => {
    const storage = new MemorySettingsStorage();
    storage.value = {
      blockIdPermission: "allow",
      futureField: { keep: true },
    };
    const store = new PluginSettingsStore(storage);
    await store.load();
    expect(store.value).toBe("allow");
    expect(store.settings).toEqual(DEFAULT_PLUGIN_SETTINGS);

    await store.update({ model: "deepseek-v4-pro", autoSave: true });
    expect(storage.value).toEqual({
      blockIdPermission: "allow",
      futureField: { keep: true },
      ...DEFAULT_PLUGIN_SETTINGS,
      model: "deepseek-v4-pro",
      autoSave: true,
    });

    const reloaded = new PluginSettingsStore(storage);
    await reloaded.load();
    expect(reloaded.value).toBe("allow");
    expect(reloaded.settings.model).toBe("deepseek-v4-pro");
    expect(reloaded.settings.autoSave).toBe(true);
  });

  it("keeps Block ID preference changes without overwriting settings", async () => {
    const storage = new MemorySettingsStorage();
    const store = new PluginSettingsStore(storage);
    await store.load();
    await store.update({ vocabularyFolder: "Notes/Words" });
    await store.set("deny");
    expect(store.value).toBe("deny");
    expect(store.settings.vocabularyFolder).toBe("Notes/Words");
    expect((storage.value as Record<string, unknown>).vocabularyFolder).toBe(
      "Notes/Words",
    );
    await store.reset();
    expect(store.value).toBe("unset");
    expect(store.settings.vocabularyFolder).toBe("Notes/Words");
  });
});

describe("settings validation boundaries", () => {
  it("normalizes paths and accepts HTTPS or loopback HTTP for a compatibility endpoint", async () => {
    const storage = new MemorySettingsStorage();
    const store = new PluginSettingsStore(storage);
    await store.load();
    await store.update({
      provider: "openai-compatible",
      model: " local-model ",
      baseUrl: " https://gateway.example/v1/ ",
      vocabularyFolder: " Notes\\Words ",
      vocabularyFile: " My Words.md ",
      defaultLanguage: " zh-CN ",
    });
    expect(store.settings).toMatchObject({
      provider: "openai-compatible",
      model: "local-model",
      baseUrl: "https://gateway.example/v1",
      vocabularyFolder: "Notes/Words",
      vocabularyFile: "My Words.md",
      defaultLanguage: "zh-CN",
    });
    await store.update({ baseUrl: "http://127.0.0.1:8787/v1/" });
    expect(store.settings.baseUrl).toBe("http://127.0.0.1:8787/v1");
    await store.update({ baseUrl: "http://localhost:8787/v1" });
    expect(store.settings.baseUrl).toBe("http://localhost:8787/v1");
  });

  it.each([
    [{ model: "   " }, "Model"],
    [{ provider: "openai-compatible", baseUrl: "" }, "Base URL"],
    [{ baseUrl: "http://example.com/v1" }, "HTTPS"],
    [{ baseUrl: "ftp://example.com/v1" }, "HTTPS"],
    [{ baseUrl: "https://user:secret@example.com/v1" }, "用户名或密码"],
    [{ baseUrl: "https://example.com/v1?key=secret" }, "查询参数"],
    [{ baseUrl: "not a url" }, "有效的网址"],
    [{ vocabularyFolder: "../outside" }, "路径"],
    [{ vocabularyFile: "bad.txt" }, "路径"],
    [{ defaultLanguage: "   " }, "Default Language"],
  ])("rejects invalid settings patch %j", async (patch, phrase) => {
    const storage = new MemorySettingsStorage();
    const store = new PluginSettingsStore(storage);
    await store.load();
    const before = structuredClone(storage.value);
    await expect(
      store.update(patch as Partial<PluginSettings>),
    ).rejects.toThrow(phrase);
    expect(storage.value).toEqual(before);
    expect(storage.saves).toBe(0);
  });

  it("keeps old valid values while falling back individually from corrupt stored settings", async () => {
    const storage = new MemorySettingsStorage();
    storage.value = {
      provider: "bad-provider",
      model: "custom-model",
      baseUrl: "http://remote.example/v1",
      vocabularyFolder: "../bad",
      vocabularyFile: "MyWords.md",
      defaultLanguage: "",
      autoSave: "yes",
      blockIdPermission: "deny",
    };
    const store = new PluginSettingsStore(storage);
    await store.load();
    expect(store.settings).toEqual({
      provider: "deepseek",
      model: "custom-model",
      baseUrl: "",
      vocabularyFolder: "AI Vocabulary",
      vocabularyFile: "MyWords.md",
      defaultLanguage: "zh-CN",
      autoSave: false,
    });
    expect(store.value).toBe("deny");
  });
});
