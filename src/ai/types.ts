import type { WordExplanation } from "../vocabulary/types";

export type AiErrorCode =
  | "MISSING_API_KEY"
  | "INVALID_CONFIG"
  | "NETWORK_ERROR"
  | "TIMEOUT"
  | "AUTHENTICATION_FAILED"
  | "INSUFFICIENT_BALANCE"
  | "RATE_LIMITED"
  | "BAD_REQUEST"
  | "PROVIDER_UNAVAILABLE"
  | "BAD_RESPONSE"
  | "TRUNCATED_RESPONSE"
  | "INVALID_RESULT"
  | "WORD_MISMATCH"
  | "CANCELLED";

export interface AiIssue {
  code: AiErrorCode;
  message: string;
}

export interface WordLookupContext {
  word: string;
  language: string;
  heading: string | null;
  paragraph: string | null;
  currentSentence: string | null;
  previousSentence: string | null;
  nextSentence: string | null;
}

export interface WordAnalysis {
  explanation: WordExplanation;
  provider: string;
  model: string;
  isMock: boolean;
}

export type WordAnalysisResult =
  | { ok: true; value: WordAnalysis }
  | { ok: false; error: AiIssue };

export interface WordProvider {
  readonly id: string;
  analyzeWord(input: WordLookupContext): Promise<WordAnalysisResult>;
}

const AI_ERROR_MESSAGES: Record<AiErrorCode, string> = {
  MISSING_API_KEY: "尚未配置 API Key，请先到插件设置中填写。",
  INVALID_CONFIG: "模型配置无效，请检查 Provider、Model 和 Base URL。",
  NETWORK_ERROR: "无法连接到模型服务，请检查网络和 Base URL 后重试。",
  TIMEOUT: "模型服务响应超时，请稍后重试。",
  AUTHENTICATION_FAILED: "模型服务认证失败，请检查 API Key。",
  INSUFFICIENT_BALANCE: "模型服务账户余额不足，请检查账户。",
  RATE_LIMITED: "模型服务请求过于频繁或已达到限额，请稍后重试。",
  BAD_REQUEST: "模型服务拒绝了请求，请检查 Model 与 Base URL。",
  PROVIDER_UNAVAILABLE: "模型服务暂时不可用，请稍后重试。",
  BAD_RESPONSE: "模型服务返回了无法识别的响应。",
  TRUNCATED_RESPONSE: "模型返回内容被截断，请重试。",
  INVALID_RESULT: "AI 返回的结果格式不完整或不正确，本次不会保存。",
  WORD_MISMATCH: "AI 返回的英文原词与选区不一致，本次不会保存。",
  CANCELLED: "查询已取消。",
};

export function aiFailure(
  code: AiErrorCode,
  message?: string,
): { ok: false; error: AiIssue } {
  return { ok: false, error: { code, message: message ?? AI_ERROR_MESSAGES[code] } };
}
