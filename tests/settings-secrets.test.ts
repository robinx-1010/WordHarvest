import { describe, expect, it } from "vitest";
import {
  ApiKeyStore,
  maskSecret,
  secretIdForProvider,
  type SecretStorageLike,
} from "../src/settings/secrets";

class MemorySecrets implements SecretStorageLike {
  values = new Map<string, string>();

  getSecret(id: string): string | null {
    return this.values.has(id) ? (this.values.get(id) ?? null) : null;
  }

  setSecret(id: string, secret: string): void {
    this.values.set(id, secret);
  }
}

describe("API key SecretStorage handling", () => {
  it("uses valid, separate secret IDs per provider", () => {
    expect(secretIdForProvider("deepseek")).toBe(
      "wordharvest-deepseek-api-key",
    );
    expect(secretIdForProvider("openai-compatible")).toBe(
      "wordharvest-openai-compatible-api-key",
    );
    for (const id of [
      secretIdForProvider("deepseek"),
      secretIdForProvider("openai-compatible"),
    ]) {
      expect(id).toMatch(/^[a-z0-9-]+$/u);
      expect(id.length).toBeLessThanOrEqual(64);
    }
  });

  it("sets, replaces, masks and clears keys per provider", () => {
    const store = new ApiKeyStore(new MemorySecrets());
    expect(store.has("deepseek")).toBe(false);
    expect(store.get("deepseek")).toBeNull();
    expect(store.masked("deepseek")).toBe("未设置");

    store.set("deepseek", "  sk-test-first-12345678  ");
    expect(store.get("deepseek")).toBe("sk-test-first-12345678");
    expect(store.has("deepseek")).toBe(true);
    const firstMask = store.masked("deepseek");
    expect(firstMask).not.toContain("sk-test-first");
    expect(firstMask).not.toContain("12345678");
    expect(firstMask).toContain("5678");

    store.set("deepseek", "sk-test-replaced-abcdefgh");
    expect(store.get("deepseek")).toBe("sk-test-replaced-abcdefgh");
    expect(store.has("openai-compatible")).toBe(false);
    store.set("openai-compatible", "dummy-custom-key");
    expect(store.get("deepseek")).toBe("sk-test-replaced-abcdefgh");
    expect(store.get("openai-compatible")).toBe("dummy-custom-key");

    store.clear("deepseek");
    expect(store.has("deepseek")).toBe(false);
    expect(store.get("deepseek")).toBeNull();
    expect(store.has("openai-compatible")).toBe(true);
  });

  it("rejects an empty new key without altering an existing key", () => {
    const store = new ApiKeyStore(new MemorySecrets());
    store.set("deepseek", "dummy-existing-key");
    expect(() => store.set("deepseek", "   ")).toThrow("不能为空");
    expect(store.get("deepseek")).toBe("dummy-existing-key");
  });

  it("masks short and long values without returning the complete value", () => {
    expect(maskSecret(null)).toBe("未设置");
    expect(maskSecret("")).toBe("未设置");
    expect(maskSecret("short")).toBe("••••••••");
    expect(maskSecret("dummy-long-value-1234")).toBe("••••••••1234");
    expect(maskSecret("dummy-long-value-1234")).not.toContain("dummy-long");
  });
});
