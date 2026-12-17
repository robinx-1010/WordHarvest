import { describe, expect, it } from "vitest";
import {
  BlockIdPreferenceStore,
  type PreferenceStorage,
} from "../src/anchors/preference";

class MemoryStorage implements PreferenceStorage {
  value: unknown = null;
  saved: unknown[] = [];
  failSave = false;

  async load(): Promise<unknown> {
    return structuredClone(this.value);
  }

  async save(data: unknown): Promise<void> {
    if (this.failSave) {
      throw new Error("simulated save failure");
    }
    this.saved.push(structuredClone(data));
    this.value = structuredClone(data);
  }
}

describe("Block ID preference persistence", () => {
  it("starts unset for missing, empty, or invalid stored values", async () => {
    for (const value of [null, {}, { blockIdPermission: "maybe" }]) {
      const storage = new MemoryStorage();
      storage.value = value;
      const store = new BlockIdPreferenceStore(storage);
      await store.load();
      expect(store.value).toBe("unset");
    }
  });

  it("persists an explicit allow decision and reloads it", async () => {
    const storage = new MemoryStorage();
    storage.value = { futureSetting: "keep me" };

    const store = new BlockIdPreferenceStore(storage);
    await store.load();
    await store.set("allow");

    expect(store.value).toBe("allow");
    expect(storage.value).toEqual({
      futureSetting: "keep me",
      blockIdPermission: "allow",
    });

    const reloaded = new BlockIdPreferenceStore(storage);
    await reloaded.load();
    expect(reloaded.value).toBe("allow");
  });

  it("persists deny and reset returns to asking next time without losing other data", async () => {
    const storage = new MemoryStorage();
    storage.value = { anotherSetting: true };
    const store = new BlockIdPreferenceStore(storage);
    await store.load();

    await store.set("deny");
    expect(store.value).toBe("deny");
    expect(storage.value).toEqual({
      anotherSetting: true,
      blockIdPermission: "deny",
    });

    await store.reset();
    expect(store.value).toBe("unset");
    expect(storage.value).toEqual({ anotherSetting: true });
  });

  it("does not change in-memory preference when saving fails", async () => {
    const storage = new MemoryStorage();
    const store = new BlockIdPreferenceStore(storage);
    await store.load();
    storage.failSave = true;

    await expect(store.set("allow")).rejects.toThrow("simulated save failure");
    expect(store.value).toBe("unset");
  });
});
