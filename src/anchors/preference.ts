import type { BlockIdPreference } from "./types";

export interface PreferenceStorage {
  load(): Promise<unknown>;
  save(data: unknown): Promise<void>;
}

export interface BlockIdPreferenceAccess {
  readonly value: BlockIdPreference;
  set(decision: "allow" | "deny"): Promise<void>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readPreference(value: unknown): BlockIdPreference {
  return value === "allow" || value === "deny" ? value : "unset";
}

/**
 * Small Vault-scoped state store. Unknown future fields are preserved so the
 * permission preference does not overwrite other settings in plugin data.json.
 */
export class BlockIdPreferenceStore implements BlockIdPreferenceAccess {
  private data: Record<string, unknown> = {};

  constructor(private readonly storage: PreferenceStorage) {}

  async load(): Promise<void> {
    const loaded = await this.storage.load();
    this.data = isRecord(loaded) ? { ...loaded } : {};
  }

  get value(): BlockIdPreference {
    return readPreference(this.data.blockIdPermission);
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
}
