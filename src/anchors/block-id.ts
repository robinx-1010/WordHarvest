import {
  extractSourceContext,
  positionAtOffset,
} from "../selection/context";
import type { SourceRange } from "../selection/types";

export type ParagraphKind =
  | "ordinary"
  | "empty"
  | "list"
  | "blockquote"
  | "table"
  | "code"
  | "heading"
  | "html"
  | "footnote"
  | "link-reference"
  | "thematic-break"
  | "other";

export interface ParagraphAnchorAnalysis {
  kind: ParagraphKind;
  isOrdinary: boolean;
  reason: string | null;
  existingBlockId: string | null;
  contentWithoutBlockId: string;
}

export interface BlockIdInsertion {
  fromOffset: number;
  fromLine: number;
  fromCh: number;
  text: string;
}

export interface BlockIdEdit {
  updatedSource: string;
  insertion: BlockIdInsertion;
}

export type BlockIdEditFailureCode =
  | "INVALID_PARAGRAPH_RANGE"
  | "INVALID_BLOCK_ID"
  | "BLOCK_ID_COLLISION";

export type BlockIdEditResult =
  | { ok: true; value: BlockIdEdit }
  | {
      ok: false;
      error: { code: BlockIdEditFailureCode; message: string };
    };

export type ParagraphRelocation =
  | { ok: true; range: SourceRange; relocated: boolean }
  | {
      ok: false;
      error: {
        code: "PARAGRAPH_CHANGED" | "PARAGRAPH_AMBIGUOUS";
        message: string;
      };
    };

const BLOCK_ID_AT_END = /[ \t]+\^([A-Za-z0-9][A-Za-z0-9-]*)[ \t]*$/;
const ANY_TRAILING_CARET = /[ \t]+\^([^\s]+)[ \t]*$/;
const ALL_BLOCK_IDS = /(?:^|[ \t])\^([A-Za-z0-9][A-Za-z0-9-]*)[ \t]*$/gm;
const GENERATED_ID_PATTERN = /^vocab-[0-9a-f]{8}$/;

const REASONS: Record<Exclude<ParagraphKind, "ordinary">, string> = {
  empty: "空段落",
  list: "列表",
  blockquote: "引用或提示框",
  table: "表格",
  code: "代码块",
  heading: "标题",
  html: "HTML 块",
  footnote: "脚注",
  "link-reference": "链接引用定义",
  "thematic-break": "分隔线",
  other: "不支持的 Markdown 结构",
};

function isListLine(line: string): boolean {
  return /^ {0,3}(?:[-+*]|\d{1,9}[.)])[ \t]+\S/.test(line);
}

function isThematicBreak(line: string): boolean {
  return /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/.test(
    line,
  );
}

function isSetextUnderline(line: string): boolean {
  return /^ {0,3}(?:=+|-+)[ \t]*$/.test(line);
}

function isAtxHeading(line: string): boolean {
  return /^ {0,3}#{1,6}(?:[ \t]+|$)/.test(line);
}

function isFence(line: string): boolean {
  return /^ {0,3}(?:`{3,}|~{3,})/.test(line);
}

function isTableDelimiter(line: string): boolean {
  if (!line.includes("|")) {
    return false;
  }
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells = trimmed.split("|").map((cell) => cell.trim());
  return (
    cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell))
  );
}

function isTable(lines: string[]): boolean {
  for (let index = 0; index < lines.length - 1; index += 1) {
    const header = lines[index] ?? "";
    const delimiter = lines[index + 1] ?? "";
    if (header.includes("|") && isTableDelimiter(delimiter)) {
      return true;
    }
  }
  return false;
}

function findNonOrdinaryKind(text: string): Exclude<ParagraphKind, "ordinary"> | null {
  const lines = text.split(/\r?\n/);
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return "empty";
  }

  if (lines.some((line) => /^ {0,3}>/.test(line))) {
    return "blockquote";
  }
  if (lines.some(isListLine)) {
    return "list";
  }
  if (
    lines.some(isFence) ||
    lines[0]?.startsWith("\t") ||
    lines[0]?.startsWith("    ")
  ) {
    return "code";
  }
  if (isTable(lines)) {
    return "table";
  }
  if (
    lines.some(isAtxHeading) ||
    lines.some((line, index) => index > 0 && isSetextUnderline(line))
  ) {
    return "heading";
  }
  if (lines.some(isThematicBreak)) {
    return "thematic-break";
  }
  if (/^\[\^[^\]]+\]:/.test(trimmed)) {
    return "footnote";
  }
  if (/^\[[^\]]+\]:[ \t]+\S/.test(trimmed)) {
    return "link-reference";
  }
  if (
    /^(?:<!--|<\?|<!\[CDATA\[|<!DOCTYPE|<![A-Z]|<\/?[A-Za-z][A-Za-z0-9-]*(?:\s|\/?>))/i.test(
      trimmed,
    )
  ) {
    return "html";
  }
  if (/^\$\$/.test(trimmed)) {
    return "other";
  }
  return null;
}

/**
 * Classifies the selected paragraph without changing the source.
 * Only a plain, non-empty Markdown paragraph is eligible for automatic anchor
 * creation. Lists, quotes, tables, code, headings, and other blocks are denied.
 */
export function analyzeParagraph(text: string): ParagraphAnchorAnalysis {
  const nonOrdinaryKind = findNonOrdinaryKind(text);
  if (nonOrdinaryKind) {
    return {
      kind: nonOrdinaryKind,
      isOrdinary: false,
      reason: REASONS[nonOrdinaryKind],
      existingBlockId: null,
      contentWithoutBlockId: text.trimEnd(),
    };
  }

  const blockIdMatch = BLOCK_ID_AT_END.exec(text);
  if (blockIdMatch) {
    return {
      kind: "ordinary",
      isOrdinary: true,
      reason: null,
      existingBlockId: blockIdMatch[1] ?? null,
      contentWithoutBlockId: text.slice(0, blockIdMatch.index).trimEnd(),
    };
  }

  if (ANY_TRAILING_CARET.test(text)) {
    return {
      kind: "other",
      isOrdinary: false,
      reason: REASONS.other,
      existingBlockId: null,
      contentWithoutBlockId: text.trimEnd(),
    };
  }

  return {
    kind: "ordinary",
    isOrdinary: true,
    reason: null,
    existingBlockId: null,
    contentWithoutBlockId: text.trimEnd(),
  };
}

/** Returns lowercase IDs so collision checks ignore Obsidian's ID casing. */
export function collectBlockIds(source: string): Set<string> {
  const found = new Set<string>();
  for (const match of source.matchAll(ALL_BLOCK_IDS)) {
    const id = match[1];
    if (id) {
      found.add(id.toLowerCase());
    }
  }
  return found;
}

export function randomVocabBlockId(): string {
  const bytes = new Uint8Array(4);
  globalThis.crypto.getRandomValues(bytes);
  return `vocab-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Generates one candidate and checks it against every ID in the note.
 * Returning null lets the caller stop without editing if a collision occurs.
 */
export function generateNewBlockId(
  existingIds: ReadonlySet<string>,
  candidateFactory: () => string = randomVocabBlockId,
): string | null {
  const candidate = candidateFactory();
  if (!GENERATED_ID_PATTERN.test(candidate)) {
    return null;
  }
  const collision = Array.from(existingIds).some(
    (existing) => existing.toLowerCase() === candidate,
  );
  return collision ? null : candidate;
}

export function createBlockIdInsertion(
  source: string,
  paragraphRange: SourceRange,
  blockId: string,
): BlockIdEditResult {
  if (
    paragraphRange.fromOffset < 0 ||
    paragraphRange.toOffset < paragraphRange.fromOffset ||
    paragraphRange.toOffset > source.length
  ) {
    return {
      ok: false,
      error: {
        code: "INVALID_PARAGRAPH_RANGE",
        message: "段落范围无效，本次没有修改原文。",
      },
    };
  }

  if (!GENERATED_ID_PATTERN.test(blockId)) {
    return {
      ok: false,
      error: {
        code: "INVALID_BLOCK_ID",
        message: "Block ID 格式无效，本次没有修改原文。",
      },
    };
  }

  if (collectBlockIds(source).has(blockId.toLowerCase())) {
    return {
      ok: false,
      error: {
        code: "BLOCK_ID_COLLISION",
        message: "生成的 Block ID 与原文冲突，本次没有修改原文。",
      },
    };
  }

  const insertAt = paragraphRange.toOffset;
  const previousCharacter = source[insertAt - 1] ?? "";
  const separator = /[ \t]/.test(previousCharacter) ? "" : " ";
  const text = `${separator}^${blockId}`;
  const updatedSource = source.slice(0, insertAt) + text + source.slice(insertAt);
  const position = positionAtOffset(source, insertAt);

  return {
    ok: true,
    value: {
      updatedSource,
      insertion: {
        fromOffset: insertAt,
        fromLine: position.line,
        fromCh: position.ch,
        text,
      },
    },
  };
}

function rangeAt(source: string, start: number, end: number): SourceRange {
  return {
    from: positionAtOffset(source, start),
    to: positionAtOffset(source, end),
    fromOffset: start,
    toOffset: end,
  };
}

function isWholeParagraphAt(source: string, start: number, end: number): boolean {
  if (start < 0 || end <= start || end > source.length) {
    return false;
  }
  const context = extractSourceContext(source, start, start + 1);
  return (
    context.paragraph?.range.fromOffset === start &&
    context.paragraph.range.toOffset === end
  );
}

/**
 * Re-finds the original paragraph after unrelated edits shifted its offsets.
 * It only accepts the old location or one unique whole-paragraph occurrence.
 */
export function relocateParagraph(
  source: string,
  previousRange: SourceRange,
  expectedText: string,
): ParagraphRelocation {
  if (expectedText.length === 0) {
    return {
      ok: false,
      error: {
        code: "PARAGRAPH_CHANGED",
        message: "原段落已经变化，请重新选择单词后查询。",
      },
    };
  }

  const { fromOffset: start, toOffset: end } = previousRange;
  if (
    start >= 0 &&
    end >= start &&
    end <= source.length &&
    source.slice(start, end) === expectedText &&
    isWholeParagraphAt(source, start, end)
  ) {
    return { ok: true, range: previousRange, relocated: false };
  }

  const candidates: number[] = [];
  let searchFrom = 0;
  while (searchFrom <= source.length) {
    const found = source.indexOf(expectedText, searchFrom);
    if (found === -1) {
      break;
    }
    const endOffset = found + expectedText.length;
    const startsAtBoundary = found === 0 || source[found - 1] === "\n";
    const nextCharacter = source[endOffset] ?? "";
    const endsAtBoundary =
      endOffset === source.length ||
      nextCharacter === "\n" ||
      (nextCharacter === "\r" && source[endOffset + 1] === "\n");
    if (
      startsAtBoundary &&
      endsAtBoundary &&
      isWholeParagraphAt(source, found, endOffset)
    ) {
      candidates.push(found);
    }
    searchFrom = found + 1;
  }

  if (candidates.length === 1) {
    const found = candidates[0];
    if (found !== undefined) {
      return {
        ok: true,
        range: rangeAt(source, found, found + expectedText.length),
        relocated: found !== start,
      };
    }
  }

  if (candidates.length > 1) {
    return {
      ok: false,
      error: {
        code: "PARAGRAPH_AMBIGUOUS",
        message: "原文中存在多个相同段落，无法确定原来的位置，请重新查询。",
      },
    };
  }

  return {
    ok: false,
    error: {
      code: "PARAGRAPH_CHANGED",
      message: "原段落已经变化，无法确认原位置，请重新选择单词后查询。",
    },
  };
}
