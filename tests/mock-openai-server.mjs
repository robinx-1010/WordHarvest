import http from "node:http";
import { pathToFileURL } from "node:url";

export const MOCK_API_KEY = "mock-local-key";
const MAX_BODY_BYTES = 1_000_000;

function mockExplanation(word) {
  return {
    english: word,
    partOfSpeech: "noun（本地模拟服务）",
    chineseMeaning: `【本地模拟】${word} 的中文释义`,
    contextualMeaning: `【本地模拟】这是 ${word} 在这篇英文样例中的语境含义。`,
    explanation: "这是本地模拟服务返回的固定解释，不是真实模型输出。",
    example: `This mock example sentence uses ${word} in a new context.`,
    exampleTranslation: `这是一条使用 ${word} 的模拟例句翻译。`,
  };
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
  });
  response.end(body);
}

/**
 * Loopback-only fake of the OpenAI-compatible chat completions endpoint.
 * It never contacts another service and never logs authorization headers.
 */
export function createMockServer(options = {}) {
  const expectedKey = options.apiKey ?? MOCK_API_KEY;
  const log = options.log ?? ((line) => console.log(line));

  return http.createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    if (request.method !== "POST" || url.pathname !== "/v1/chat/completions") {
      sendJson(response, 404, { error: { message: "not found" } });
      return;
    }
    if (request.headers.authorization !== `Bearer ${expectedKey}`) {
      sendJson(response, 401, { error: { message: "invalid mock key" } });
      return;
    }

    const chunks = [];
    let size = 0;
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => {
      let body;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {
        sendJson(response, 400, { error: { message: "invalid JSON request" } });
        return;
      }

      const messages = Array.isArray(body.messages) ? body.messages : [];
      const user = [...messages].reverse().find((message) => message?.role === "user");
      const content = typeof user?.content === "string" ? user.content : "";
      const match = /Selected English word: "([^"]+)"/u.exec(content);
      const model = typeof body.model === "string" ? body.model : "";
      if (!match?.[1] || !model) {
        sendJson(response, 400, { error: { message: "missing word or model" } });
        return;
      }
      const word = match[1];
      log(`[mock-openai] POST /v1/chat/completions model=${model} word=${word}`);

      if (word.toLowerCase() === "malformed") {
        sendJson(response, 200, {
          choices: [
            {
              finish_reason: "stop",
              message: { role: "assistant", content: "not JSON from mock" },
            },
          ],
        });
        return;
      }

      sendJson(response, 200, {
        id: "chatcmpl-local-mock",
        object: "chat.completion",
        model,
        choices: [
          {
            index: 0,
            finish_reason: "stop",
            message: {
              role: "assistant",
              content: JSON.stringify(mockExplanation(word)),
            },
          },
        ],
      });
    });
  });
}

const isEntryPoint =
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntryPoint) {
  const port = Number(process.env.MOCK_PORT ?? 8787);
  const host = "127.0.0.1";
  const server = createMockServer();
  server.listen(port, host, () => {
    console.log(`Mock OpenAI-compatible API listening on http://${host}:${port}/v1`);
    console.log(`Use API Key: ${MOCK_API_KEY}`);
    console.log("This is a local fake. No real model is called.");
  });
}
