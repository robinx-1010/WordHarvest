import type { AiProviderId } from "../settings/types";

export const DEEPSEEK_API_BASE_URL = "https://api.deepseek.com";

export type BaseUrlValidation =
  | { ok: true; value: string }
  | { ok: false; message: string };

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export function validateAiBaseUrl(input: string): BaseUrlValidation {
  const trimmed = input.trim();
  if (trimmed.length === 0) {
    return { ok: true, value: "" };
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, message: "Base URL 不是有效的网址。" };
  }

  if (url.username || url.password) {
    return { ok: false, message: "Base URL 不能包含用户名或密码。" };
  }
  if (url.search || url.hash) {
    return { ok: false, message: "Base URL 不能包含查询参数或片段。" };
  }
  if (url.protocol === "https:") {
    // HTTPS is accepted for both remote and local endpoints.
  } else if (
    url.protocol === "http:" &&
    LOOPBACK_HOSTS.has(url.hostname.toLowerCase())
  ) {
    // HTTP is allowed only for a loopback address used by a local model.
  } else {
    return {
      ok: false,
      message: "Base URL 必须使用 HTTPS；只有本机回环地址可以使用 HTTP。",
    };
  }

  url.pathname = url.pathname.replace(/\/+$/u, "");
  return { ok: true, value: url.toString().replace(/\/$/u, "") };
}

export type AiEndpointResult =
  | { ok: true; baseUrl: string; endpoint: string }
  | { ok: false; message: string };

export function resolveAiEndpoint(
  provider: AiProviderId,
  configuredBaseUrl: string,
): AiEndpointResult {
  if (provider === "deepseek") {
    const baseUrl = DEEPSEEK_API_BASE_URL;
    return {
      ok: true,
      baseUrl,
      endpoint: `${baseUrl}/chat/completions`,
    };
  }

  const validation = validateAiBaseUrl(configuredBaseUrl);
  if (!validation.ok) {
    return validation;
  }
  if (validation.value.length === 0) {
    return {
      ok: false,
      message: "使用 OpenAI 兼容 API 时必须填写 Base URL。",
    };
  }
  return {
    ok: true,
    baseUrl: validation.value,
    endpoint: `${validation.value}/chat/completions`,
  };
}
