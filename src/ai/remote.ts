import type { WordExplanation } from "../vocabulary/types";
import {
  buildChatCompletionsRequest,
  parseChatCompletionResponse,
  type AiRuntimeConfig,
  type HttpRequestPlan,
} from "./protocol";
import {
  aiFailure,
  type WordAnalysisResult,
  type WordLookupContext,
  type WordProvider,
} from "./types";

export interface HttpTransportResponse {
  status: number;
  bodyText: string;
}

export type HttpTransport = (
  request: HttpRequestPlan,
) => Promise<HttpTransportResponse>;

class RequestTimeout extends Error {}

async function withTimeout<T>(promise: Promise<T>, milliseconds: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new RequestTimeout()), milliseconds);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export interface RemoteWordProviderOptions {
  config: AiRuntimeConfig;
  transport: HttpTransport;
  timeoutMs?: number;
}

export class RemoteWordProvider implements WordProvider {
  readonly id: string;

  constructor(private readonly options: RemoteWordProviderOptions) {
    this.id = options.config.provider;
  }

  async analyzeWord(input: WordLookupContext): Promise<WordAnalysisResult> {
    const request = buildChatCompletionsRequest(this.options.config, input);
    if (!request.ok) {
      return request;
    }
    let response: HttpTransportResponse;
    try {
      response = await withTimeout(
        this.options.transport(request.value),
        this.options.timeoutMs ?? 30_000,
      );
    } catch (error) {
      if (error instanceof RequestTimeout) {
        return aiFailure("TIMEOUT");
      }
      return aiFailure("NETWORK_ERROR");
    }

    const parsed = parseChatCompletionResponse(
      response.status,
      response.bodyText,
      input.word,
    );
    if (!parsed.ok) {
      return parsed;
    }
    return {
      ok: true,
      value: {
        explanation: parsed.value,
        provider: this.options.config.provider,
        model: this.options.config.model,
        isMock: false,
      },
    };
  }
}

export async function analyzeWordWithRemote(
  config: AiRuntimeConfig,
  input: WordLookupContext,
  transport: HttpTransport,
  timeoutMs = 30_000,
): Promise<WordAnalysisResult> {
  return new RemoteWordProvider({ config, transport, timeoutMs }).analyzeWord(
    input,
  );
}
