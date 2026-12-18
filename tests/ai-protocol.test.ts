import { describe, expect, it } from "vitest";
import { MockWordProvider } from "../src/ai/mock-provider";
import {
  buildChatCompletionsRequest,
  parseChatCompletionResponse,
  parseWordExplanation,
  type AiRuntimeConfig,
} from "../src/ai/protocol";
import { analyzeWordWithRemote, type HttpTransport } from "../src/ai/remote";
import type { WordLookupContext } from "../src/ai/types";

const lookup: WordLookupContext = {
  word: "ubiquitous",
  language: "zh-CN",
  heading: "Context",
  paragraph: "The technology has become ubiquitous in modern society.",
  currentSentence: "The technology has become ubiquitous in modern society.",
  previousSentence: null,
  nextSentence: null,
};

const explanation = {
  english: "ubiquitous",
  partOfSpeech: "adjective",
  chineseMeaning: "无处不在的；普遍存在的",
  englishMeaning: "Seeming to be everywhere at the same time.",
  example: "The technology has become ubiquitous in modern society.",
  exampleTranslation: "这项技术在现代社会已经变得无处不在。",
};

function apiResponse(content: string, finishReason = "stop"): string {
  return JSON.stringify({
    choices: [{ finish_reason: finishReason, message: { content } }],
  });
}

function config(overrides: Partial<AiRuntimeConfig> = {}): AiRuntimeConfig {
  return {
    provider: "deepseek",
    apiKey: "sk-dummy-test-key-not-real",
    model: "deepseek-flash",
    baseUrl: "",
    ...overrides,
  };
}

describe("chat completion request boundary", () => {
  it("builds a DeepSeek request with the official endpoint and context-only prompt", () => {
    const result = buildChatCompletionsRequest(config(), lookup);
    if (!result.ok) {
      throw new Error(result.error.message);
    }
    expect(result.value.url).toBe("https://api.deepseek.com/chat/completions");
    expect(result.value.method).toBe("POST");
    expect(result.value.headers.Authorization).toBe(
      "Bearer sk-dummy-test-key-not-real",
    );
    expect(result.value.headers["Content-Type"]).toBe("application/json");

    const body = JSON.parse(result.value.body) as Record<string, unknown>;
    expect(body).toMatchObject({
      model: "deepseek-flash",
      temperature: 0.2,
      response_format: { type: "json_object" },
      thinking: { type: "disabled" },
    });
    expect(result.value.body).not.toContain("sk-dummy-test-key-not-real");
    expect(result.value.body).not.toContain("articles/demo.md");
    const messages = body.messages as Array<{ role: string; content: string }>;
    expect(messages[0]?.role).toBe("system");
    expect(messages[0]?.content).toContain("JSON");
    expect(messages[0]?.content).toContain(
      "english, partOfSpeech, chineseMeaning, englishMeaning, example, exampleTranslation",
    );
    expect(messages[0]?.content).not.toContain("contextualMeaning");
    expect(messages[0]?.content).not.toContain("seven");
    expect(messages[1]?.content).toContain('Selected English word: "ubiquitous"');
    expect(messages[1]?.content).toContain("Context");
    expect(messages[1]?.content).toContain("The technology has become ubiquitous");
    expect(messages[1]?.content).not.toMatch(/demo\.md|[A-Za-z]:\\/u);
  });

  it("builds an OpenAI-compatible request and normalizes its endpoint", () => {
    const result = buildChatCompletionsRequest(
      config({
        provider: "openai-compatible",
        baseUrl: "https://gateway.example/v1/",
        model: "custom-model",
      }),
      lookup,
    );
    if (!result.ok) {
      throw new Error(result.error.message);
    }
    expect(result.value.url).toBe("https://gateway.example/v1/chat/completions");
    const body = JSON.parse(result.value.body) as Record<string, unknown>;
    expect(body.model).toBe("custom-model");
    expect(body.thinking).toBeUndefined();
    expect(body.response_format).toEqual({ type: "json_object" });
  });

  it("allows loopback HTTP for a local mock but rejects remote HTTP and missing auth", () => {
    const local = buildChatCompletionsRequest(
      config({
        provider: "openai-compatible",
        baseUrl: "http://127.0.0.1:8787/v1",
      }),
      lookup,
    );
    expect(local.ok).toBe(true);
    if (local.ok) {
      expect(local.value.url).toBe("http://127.0.0.1:8787/v1/chat/completions");
    }

    const remoteHttp = buildChatCompletionsRequest(
      config({ provider: "openai-compatible", baseUrl: "http://example.com/v1" }),
      lookup,
    );
    expect(!remoteHttp.ok && remoteHttp.error.code).toBe("INVALID_CONFIG");
    expect(!remoteHttp.ok && remoteHttp.error.message).toContain("HTTPS");

    const noKey = buildChatCompletionsRequest(config({ apiKey: "  " }), lookup);
    expect(!noKey.ok && noKey.error.code).toBe("MISSING_API_KEY");
    const noModel = buildChatCompletionsRequest(config({ model: "" }), lookup);
    expect(!noModel.ok && noModel.error.code).toBe("INVALID_CONFIG");
  });
});

describe("AI result validation", () => {
  it("accepts a complete JSON object, including a fenced JSON result", () => {
    const direct = parseWordExplanation(JSON.stringify(explanation));
    expect(direct.ok).toBe(true);
    if (direct.ok) {
      expect(direct.value).toEqual(explanation);
    }
    const fenced = parseWordExplanation("```json\n" + JSON.stringify(explanation) + "\n```");
    expect(fenced.ok).toBe(true);
  });

  it.each([
    ["not json", "INVALID_RESULT"],
    [JSON.stringify({ ...explanation, englishMeaning: "" }), "INVALID_RESULT"],
    [
      JSON.stringify({
        english: "ubiquitous",
        partOfSpeech: "adjective",
        chineseMeaning: "无处不在的",
        contextualMeaning: "旧版语境含义",
        explanation: "旧版解释",
        example: "Old example.",
        exampleTranslation: "旧翻译",
      }),
      "INVALID_RESULT",
    ],
    [JSON.stringify({ ...explanation, extra: "unexpected" }), "INVALID_RESULT"],
    [JSON.stringify({ ...explanation, exampleTranslation: 42 }), "INVALID_RESULT"],
    [JSON.stringify(explanation).slice(0, -12), "INVALID_RESULT"],
    [JSON.stringify([explanation]), "INVALID_RESULT"],
    ["null", "INVALID_RESULT"],
  ])("rejects malformed/truncated/structurally wrong result: %s", (raw, code) => {
    const result = parseWordExplanation(raw);
    expect(!result.ok && result.error.code).toBe(code);
  });

  it("validates the chat completion envelope and finish reason", () => {
    const good = parseChatCompletionResponse(
      200,
      apiResponse(JSON.stringify(explanation)),
      "ubiquitous",
    );
    expect(good.ok).toBe(true);
    if (good.ok) {
      expect(good.value.english).toBe("ubiquitous");
    }

    const truncated = parseChatCompletionResponse(
      200,
      apiResponse(JSON.stringify(explanation), "length"),
      "ubiquitous",
    );
    expect(!truncated.ok && truncated.error.code).toBe("TRUNCATED_RESPONSE");

    const bad = parseChatCompletionResponse(200, "not-json", "ubiquitous");
    expect(!bad.ok && bad.error.code).toBe("BAD_RESPONSE");

    const wrongWord = parseChatCompletionResponse(
      200,
      apiResponse(JSON.stringify({ ...explanation, english: "resilient" })),
      "ubiquitous",
    );
    expect(!wrongWord.ok && wrongWord.error.code).toBe("WORD_MISMATCH");
  });

  it("accepts only the six-field explanation structure", () => {
    const parsed = parseWordExplanation(JSON.stringify(explanation));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(Object.keys(parsed.value).sort()).toEqual([
        "chineseMeaning",
        "english",
        "englishMeaning",
        "example",
        "exampleTranslation",
        "partOfSpeech",
      ]);
    }
    const missingDefinition = { ...explanation } as Record<string, unknown>;
    delete missingDefinition.englishMeaning;
    expect(parseWordExplanation(JSON.stringify(missingDefinition)).ok).toBe(false);
  });

  it.each([
    [401, "AUTHENTICATION_FAILED"],
    [403, "AUTHENTICATION_FAILED"],
    [402, "INSUFFICIENT_BALANCE"],
    [429, "RATE_LIMITED"],
    [400, "BAD_REQUEST"],
    [404, "BAD_REQUEST"],
    [500, "PROVIDER_UNAVAILABLE"],
    [503, "PROVIDER_UNAVAILABLE"],
  ])("maps HTTP %i to %s without exposing the response body", (status, code) => {
    const result = parseChatCompletionResponse(status, "sensitive server message", "ubiquitous");
    expect(!result.ok && result.error.code).toBe(code);
    expect(!result.ok && result.error.message).not.toContain("sensitive server");
  });
});

describe("remote provider with an injected transport", () => {
  it("sends the built request, parses a valid response, and labels it as real provider data", async () => {
    let seen = "";
    const transport: HttpTransport = async (request) => {
      seen = JSON.stringify(request);
      return { status: 200, bodyText: apiResponse(JSON.stringify(explanation)) };
    };
    const result = await analyzeWordWithRemote(config(), lookup, transport);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toMatchObject({
        provider: "deepseek",
        model: "deepseek-flash",
        isMock: false,
      });
      expect(result.value.explanation).toEqual(explanation);
    }
    expect(seen).toContain("https://api.deepseek.com/chat/completions");
  });

  it("returns clear errors for network failure, timeout, and HTTP auth failure", async () => {
    const network = await analyzeWordWithRemote(config(), lookup, async () => {
      throw new Error("simulated network down");
    });
    expect(!network.ok && network.error.code).toBe("NETWORK_ERROR");

    const timeout = await analyzeWordWithRemote(
      config(),
      lookup,
      async () => {
        await new Promise((resolve) => setTimeout(resolve, 80));
        return { status: 200, bodyText: apiResponse(JSON.stringify(explanation)) };
      },
      10,
    );
    expect(!timeout.ok && timeout.error.code).toBe("TIMEOUT");

    const auth = await analyzeWordWithRemote(config(), lookup, async () => {
      return { status: 401, bodyText: "bad key" };
    });
    expect(!auth.ok && auth.error.code).toBe("AUTHENTICATION_FAILED");
  });

  it("never calls the transport when the key is missing", async () => {
    let called = false;
    const result = await analyzeWordWithRemote(
      config({ apiKey: "" }),
      lookup,
      async () => {
        called = true;
        return { status: 200, bodyText: "" };
      },
    );
    expect(!result.ok && result.error.code).toBe("MISSING_API_KEY");
    expect(called).toBe(false);
  });
});

describe("mock provider", () => {
  it("returns deterministic, clearly labelled mock word data without network", async () => {
    const provider = new MockWordProvider();
    const result = await provider.analyzeWord(lookup);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toMatchObject({
        provider: "mock",
        model: "local-mock",
        isMock: true,
      });
      expect(result.value.explanation.english).toBe("ubiquitous");
      expect(result.value.explanation.chineseMeaning).toContain("模拟");
      expect(
        Object.values(result.value.explanation).every(
          (value) => value.trim().length > 0,
        ),
      ).toBe(true);
    }
  });

  it("supports scripted responses for panel tests", async () => {
    const provider = new MockWordProvider({
      respond: (input) => ({
        ...explanation,
        english: input.word,
        englishMeaning: "A custom mock English definition.",
      }),
    });
    const result = await provider.analyzeWord(lookup);
    expect(result.ok && result.value.explanation.englishMeaning).toBe(
      "A custom mock English definition.",
    );
  });
});
