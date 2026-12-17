import { requestUrl } from "obsidian";
import type { HttpRequestPlan } from "./protocol";
import type { HttpTransport } from "./remote";

/**
 * Uses Obsidian's HTTP API (no browser CORS restriction). throw:false lets the
 * provider classify status codes without putting response bodies in the UI.
 */
export const obsidianHttpTransport: HttpTransport = async (request: HttpRequestPlan) => {
  const response = await requestUrl({
    url: request.url,
    method: request.method,
    contentType: "application/json",
    headers: request.headers,
    body: request.body,
    throw: false,
  });
  return { status: response.status, bodyText: response.text };
};
