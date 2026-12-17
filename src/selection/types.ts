export interface SourcePosition {
  line: number;
  ch: number;
}

export interface SourceRange {
  from: SourcePosition;
  to: SourcePosition;
  fromOffset: number;
  toOffset: number;
}

export interface SourceFileIdentity {
  path: string;
  name: string;
}

export type SelectionDirection = "forward" | "backward" | "none";

export type SelectionErrorCode =
  | "EMPTY_SELECTION"
  | "NO_ACTIVE_FILE"
  | "MULTIPLE_SELECTIONS"
  | "PHRASE_OR_SENTENCE"
  | "UNSUPPORTED_TEXT"
  | "SELECTION_MISMATCH";

export interface SelectionIssue {
  code: SelectionErrorCode;
  message: string;
}

const ISSUE_MESSAGES: Record<SelectionErrorCode, string> = {
  EMPTY_SELECTION: "请先选择一个英文单词。",
  NO_ACTIVE_FILE: "未找到当前 Markdown 文件，无法获取原文语境。",
  MULTIPLE_SELECTIONS: "当前有多个选区或光标，请只保留一个英文单词选区。",
  PHRASE_OR_SENTENCE: "当前只支持单个英文单词，选中的内容看起来是短语或句子。",
  UNSUPPORTED_TEXT: "当前只支持单个英文单词，选区包含非英文文字、数字或不支持的符号。",
  SELECTION_MISMATCH: "无法将当前选区与原文对应，请重新选择英文单词。",
};

export function createSelectionIssue(
  code: SelectionErrorCode,
  message?: string,
): SelectionIssue {
  return { code, message: message ?? ISSUE_MESSAGES[code] };
}
