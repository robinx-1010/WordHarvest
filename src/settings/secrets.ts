import type { AiProviderId } from "./types";

export interface SecretStorageLike {
  getSecret(id: string): string | null;
  setSecret(id: string, secret: string): void;
}

export function secretIdForProvider(provider: AiProviderId): string {
  return `wordharvest-${provider}-api-key`;
}

export function maskSecret(secret: string | null): string {
  if (!secret || secret.trim().length === 0) {
    return "未设置";
  }
  if (secret.length <= 8) {
    return "••••••••";
  }
  return `••••••••${secret.slice(-4)}`;
}

/**
 * Keys live in Obsidian's SecretStorage, never in plugin data.json or Markdown.
 * Separate provider IDs keep a DeepSeek key when switching to a custom gateway.
 */
export class ApiKeyStore {
  constructor(private readonly secrets: SecretStorageLike) {}

  get(provider: AiProviderId): string | null {
    const value = this.secrets.getSecret(secretIdForProvider(provider));
    return value && value.trim().length > 0 ? value : null;
  }

  has(provider: AiProviderId): boolean {
    return this.get(provider) !== null;
  }

  masked(provider: AiProviderId): string {
    return maskSecret(this.get(provider));
  }

  set(provider: AiProviderId, key: string): void {
    const trimmed = key.trim();
    if (trimmed.length === 0) {
      throw new Error("API Key 不能为空。");
    }
    this.secrets.setSecret(secretIdForProvider(provider), trimmed);
  }

  clear(provider: AiProviderId): void {
    this.secrets.setSecret(secretIdForProvider(provider), "");
  }
}
