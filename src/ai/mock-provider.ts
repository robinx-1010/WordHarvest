import type { WordExplanation } from "../vocabulary/types";
import {
  aiFailure,
  type WordAnalysisResult,
  type WordLookupContext,
  type WordProvider,
} from "./types";

export interface MockWordProviderOptions {
  delayMs?: number;
  respond?: (input: WordLookupContext) => Promise<WordExplanation> | WordExplanation;
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * Deterministic local stand-in for the real model. Its output is explicitly
 * labelled as mock data so it can never be mistaken for a real AI answer.
 */
export class MockWordProvider implements WordProvider {
  readonly id = "mock";

  constructor(private readonly options: MockWordProviderOptions = {}) {}

  async analyzeWord(input: WordLookupContext): Promise<WordAnalysisResult> {
    if (this.options.delayMs && this.options.delayMs > 0) {
      await delay(this.options.delayMs);
    }
    try {
      const explanation = this.options.respond
        ? await this.options.respond(input)
        : this.defaultExplanation(input);
      return {
        ok: true,
        value: {
          explanation,
          provider: "mock",
          model: "local-mock",
          isMock: true,
        },
      };
    } catch {
      return aiFailure("BAD_RESPONSE");
    }
  }

  private defaultExplanation(input: WordLookupContext): WordExplanation {
    return {
      english: input.word,
      partOfSpeech: "noun（模拟数据）",
      chineseMeaning: `【模拟】${input.word} 的中文释义`,
      contextualMeaning: `【模拟】这是 ${input.word} 在当前原文语境中的具体含义。`,
      explanation: "这是本地模拟结果，不是真实 AI 返回的解释。",
      example: `This is a mock example sentence using ${input.word}.`,
      exampleTranslation: `这是一条使用 ${input.word} 的模拟例句翻译。`,
    };
  }
}
