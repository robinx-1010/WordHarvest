import type { SourceLinkResolution } from "../anchors/types";
import type { SourceRange } from "../selection/types";
import { normalizeEnglishWord } from "../selection/word";
import type {
  StoredSourceAnchor,
  StoredSourceContext,
  StoredVocabularyRecord,
  VocabularyIssue,
  VocabularyRecordDraft,
  VocabularySaveInput,
  WordExplanation,
} from "./types";

export const DEFAULT_VOCABULARY_FOLDER = "WordHarvest";
export const DEFAULT_VOCABULARY_FILE = "Vocabulary.md";
export const VOCABULARY_HEADER = [
  "# WordHarvest",
  "",
  "> 由 WordHarvest 创建。每条记录可以用普通 Markdown 阅读；请保留隐藏注释，它们用于去重与后续管理。",
].join("\n");

const RECORD_BLOCK =
  /<!-- wordharvest-record:v1:([A-Za-z0-9+/=_-]+) -->\r?\n([\s\S]*?)<!-- \/wordharvest-record -->/g;
const START_MARKER_COUNT = /<!-- wordharvest-record:v1:/g;
const END_MARKER = "<!-- /wordharvest-record -->";
const RECORD_ID_PATTERN = /^wordharvest-[0-9a-f]{16}$/;

function failure(
  code: VocabularyIssue["code"],
  message: string,
): { ok: false; error: VocabularyIssue } {
  return { ok: false, error: { code, message } };
}

function bytesToBinary(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(
      ...bytes.subarray(index, index + chunkSize),
    );
  }
  return binary;
}

function encodeMetadataToken(text: string): string {
  // Standard Base64 avoids '-' so a random token can never contain '--',
  // which is not allowed inside an HTML comment.
  return btoa(bytesToBinary(new TextEncoder().encode(text)));
}

function decodeMetadataToken(token: string): string | null {
  try {
    // Also accept the URL-safe alphabet used by the early Step 4 runtime tests.
    const normalized = token.replaceAll("-", "+").replaceAll("_", "/");
    const padding = "=".repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(normalized + padding);
    const bytes = Uint8Array.from(binary, (character) =>
      character.charCodeAt(0),
    );
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

export function randomVocabularyRecordId(): string {
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  return `wordharvest-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Escapes a value for a single Markdown list line while keeping it readable.
 * Line breaks are collapsed, and HTML/Markdown formatting characters are
 * neutralized so arbitrary definitions or examples cannot break the record.
 */
export function escapeMarkdownInline(value: string): string {
  return value
    .replace(/\s+/gu, " ")
    .trim()
    .replaceAll("\\", "\\\\")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/[`*_\[\]|~$#]/gu, "\\$&");
}

function normalizeExplanation(
  explanation: WordExplanation,
): { ok: true; value: WordExplanation } | { ok: false; error: VocabularyIssue } {
  const keys: Array<keyof WordExplanation> = [
    "english",
    "partOfSpeech",
    "chineseMeaning",
    "contextualMeaning",
    "explanation",
    "example",
    "exampleTranslation",
  ];

  const normalized = {} as WordExplanation;
  for (const key of keys) {
    const value = explanation[key];
    if (typeof value !== "string" || value.trim().length === 0) {
      return failure(
        "INVALID_INPUT",
        `字段 ${key} 不能为空，本次没有保存任何内容。`,
      );
    }
    normalized[key] = value.trim().replace(/\r\n?/gu, "\n");
  }
  return { ok: true, value: normalized };
}

function isRecordObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isSourceLinkResolution(value: unknown): value is SourceLinkResolution {
  return (
    value === "existing-block" ||
    value === "added-block" ||
    value === "heading-fallback" ||
    value === "file-fallback"
  );
}

function readAnchor(value: unknown): StoredSourceAnchor | null {
  if (!isRecordObject(value)) {
    return null;
  }
  const {
    link,
    subpath,
    blockId,
    resolution,
    exact,
    locator,
  } = value;
  if (
    typeof link !== "string" ||
    typeof subpath !== "string" ||
    !isNullableString(blockId) ||
    !isSourceLinkResolution(resolution) ||
    typeof exact !== "boolean" ||
    typeof locator !== "string" ||
    locator.length === 0
  ) {
    return null;
  }
  return { link, subpath, blockId, resolution, exact, locator };
}

function readContext(value: unknown): StoredSourceContext | null {
  if (!isRecordObject(value)) {
    return null;
  }
  const { paragraph, previousSentence, currentSentence, nextSentence } = value;
  if (
    !isNullableString(paragraph) ||
    !isNullableString(previousSentence) ||
    !isNullableString(currentSentence) ||
    !isNullableString(nextSentence)
  ) {
    return null;
  }
  return { paragraph, previousSentence, currentSentence, nextSentence };
}

function readStoredRecord(value: unknown): StoredVocabularyRecord | null {
  if (!isRecordObject(value)) {
    return null;
  }
  const anchor = readAnchor(value.anchor);
  const sourceContext = readContext(value.sourceContext);
  if (
    !anchor ||
    !sourceContext ||
    value.schemaVersion !== 1 ||
    typeof value.recordId !== "string" ||
    !RECORD_ID_PATTERN.test(value.recordId) ||
    typeof value.word !== "string" ||
    typeof value.normalizedWord !== "string" ||
    typeof value.sourcePath !== "string" ||
    typeof value.sourceName !== "string" ||
    !isNullableString(value.sourceHeading) ||
    typeof value.queriedAt !== "string" ||
    typeof value.language !== "string" ||
    !isNullableString(value.provider) ||
    !isNullableString(value.model)
  ) {
    return null;
  }
  return {
    schemaVersion: 1,
    recordId: value.recordId,
    word: value.word,
    normalizedWord: value.normalizedWord,
    sourcePath: value.sourcePath,
    sourceName: value.sourceName,
    sourceHeading: value.sourceHeading,
    sourceContext,
    anchor,
    queriedAt: value.queriedAt,
    language: value.language,
    provider: value.provider,
    model: value.model,
  };
}

export interface ParsedVocabularyRecord {
  record: StoredVocabularyRecord;
  raw: string;
}

export interface VocabularyParseResult {
  records: ParsedVocabularyRecord[];
  issues: string[];
}

/**
 * Reads records only from this plugin's hidden metadata marker. Arbitrary
 * Markdown without markers is treated as user-owned content and left intact.
 */
export function parseVocabularyMarkdown(content: string): VocabularyParseResult {
  const issues: string[] = [];
  const records: ParsedVocabularyRecord[] = [];
  const starts = Array.from(content.matchAll(START_MARKER_COUNT)).length;
  const ends = content.split(END_MARKER).length - 1;
  if (starts !== ends) {
    issues.push("生词库中的隐藏记录注释开始与结束标记数量不一致。");
  }

  let matches = 0;
  for (const match of content.matchAll(RECORD_BLOCK)) {
    matches += 1;
    const token = match[1];
    if (!token) {
      issues.push(`第 ${matches} 条生词记录缺少元数据。`);
      continue;
    }
    const json = decodeMetadataToken(token);
    if (json === null) {
      issues.push(`第 ${matches} 条生词记录的元数据编码无效。`);
      continue;
    }
    let decoded: unknown;
    try {
      decoded = JSON.parse(json);
    } catch {
      issues.push(`第 ${matches} 条生词记录的元数据不是有效 JSON。`);
      continue;
    }
    const record = readStoredRecord(decoded);
    if (!record) {
      issues.push(`第 ${matches} 条生词记录的元数据字段不完整或格式不正确。`);
      continue;
    }
    records.push({ record, raw: match[0] });
  }

  if (matches !== starts) {
    issues.push("生词库中存在无法完整配对或结构损坏的记录注释。");
  }

  return { records, issues };
}

export function computeVocabularyDedupeKey(record: StoredVocabularyRecord): string {
  return JSON.stringify([
    record.normalizedWord,
    record.sourcePath.normalize("NFC"),
    record.anchor.locator,
  ]);
}

function makeAnchor(
  input: VocabularySaveInput,
  recordId: string,
): { ok: true; value: StoredSourceAnchor } | { ok: false; error: VocabularyIssue } {
  const { snapshot, sourceLink } = input;
  if (
    typeof sourceLink?.link !== "string" ||
    sourceLink.link.trim().length === 0 ||
    /[\r\n]/u.test(sourceLink.link) ||
    sourceLink.targetPath !== snapshot.file.path ||
    sourceLink.alias !== snapshot.word.text
  ) {
    return failure(
      "INVALID_SOURCE_LINK",
      "原文链接不完整或与当前选区不一致，本次没有保存任何内容。",
    );
  }

  const isBlockResolution =
    sourceLink.resolution === "existing-block" ||
    sourceLink.resolution === "added-block";
  if (
    sourceLink.exact !== isBlockResolution ||
    (isBlockResolution &&
      (!sourceLink.blockId ||
        sourceLink.subpath !== `#^${sourceLink.blockId}`)) ||
    (sourceLink.resolution === "heading-fallback" &&
      (sourceLink.blockId !== null || !sourceLink.subpath.startsWith("#"))) ||
    (sourceLink.resolution === "file-fallback" &&
      (sourceLink.blockId !== null || sourceLink.subpath !== ""))
  ) {
    return failure(
      "INVALID_SOURCE_LINK",
      "原文链接的定位方式不一致，本次没有保存任何内容。",
    );
  }

  if (!RECORD_ID_PATTERN.test(recordId)) {
    return failure(
      "INVALID_INPUT",
      "无法生成有效的生词记录 ID，本次没有保存任何内容。",
    );
  }

  const paragraphRange: SourceRange | null =
    sourceLink.paragraphRange ?? snapshot.paragraph?.range ?? null;
  const locator = sourceLink.exact
    ? `block:${(sourceLink.blockId ?? "").toLowerCase()}`
    : [
        "fallback",
        sourceLink.resolution,
        sourceLink.subpath,
        paragraphRange
          ? `${paragraphRange.fromOffset}:${paragraphRange.toOffset}`
          : `word:${snapshot.word.range.fromOffset}:${snapshot.word.range.toOffset}`,
      ].join(":");

  return {
    ok: true,
    value: {
      link: sourceLink.link,
      subpath: sourceLink.subpath,
      blockId: sourceLink.blockId,
      resolution: sourceLink.resolution,
      exact: sourceLink.exact,
      locator,
    },
  };
}

export interface VocabularyBuildDependencies {
  createRecordId?: () => string;
  now?: () => Date;
}

export type VocabularyDraftResult =
  | { ok: true; value: VocabularyRecordDraft }
  | { ok: false; error: VocabularyIssue };

/**
 * Validates the Save payload and builds the metadata stored with the entry.
 * Nothing here touches the vault; invalid inputs can never create a file.
 */
export function buildVocabularyRecordDraft(
  input: VocabularySaveInput,
  dependencies: VocabularyBuildDependencies = {},
): VocabularyDraftResult {
  const snapshot = input?.snapshot;
  const sourceLink = input?.sourceLink;
  if (!snapshot || !sourceLink || !input.explanation) {
    return failure(
      "INVALID_INPUT",
      "保存数据不完整，本次没有保存任何内容。",
    );
  }

  const normalized = normalizeExplanation(input.explanation);
  if (!normalized.ok) {
    return normalized;
  }
  const explanation = normalized.value;
  const normalizedWord = normalizeEnglishWord(snapshot.word.text);
  if (normalizeEnglishWord(explanation.english) !== normalizedWord) {
    return failure(
      "WORD_MISMATCH",
      "AI 返回的英文原词与当前选区不一致，本次没有保存任何内容。",
    );
  }

  const recordId = (dependencies.createRecordId ?? randomVocabularyRecordId)();
  const anchorResult = makeAnchor(input, recordId);
  if (!anchorResult.ok) {
    return anchorResult;
  }

  const defaultNow = dependencies.now ?? (() => new Date());
  const queriedAt = input.queriedAt?.trim() || defaultNow().toISOString();
  const parsedTime = Date.parse(queriedAt);
  if (Number.isNaN(parsedTime)) {
    return failure(
      "INVALID_INPUT",
      "查询时间格式无效，本次没有保存任何内容。",
    );
  }
  const language = input.language?.trim() || "zh-CN";
  const provider = input.provider?.trim() || null;
  const model = input.model?.trim() || null;
  const sentences = snapshot.sentences;
  const sourceContext: StoredSourceContext = {
    paragraph: snapshot.paragraph?.text ?? null,
    previousSentence: sentences?.previous ?? null,
    currentSentence: sentences?.current ?? null,
    nextSentence: sentences?.next ?? null,
  };

  return {
    ok: true,
    value: {
      record: {
        schemaVersion: 1,
        recordId,
        word: snapshot.word.text,
        normalizedWord,
        sourcePath: snapshot.file.path,
        sourceName: snapshot.file.name,
        sourceHeading: snapshot.heading?.text ?? null,
        sourceContext,
        anchor: anchorResult.value,
        queriedAt: new Date(parsedTime).toISOString(),
        language,
        provider,
        model,
      },
      explanation,
    },
  };
}

export function renderVocabularyEntry(
  record: StoredVocabularyRecord,
  explanation: WordExplanation,
  entryNumber: number,
): string {
  const metadataToken = encodeMetadataToken(JSON.stringify(record));
  const context =
    record.sourceContext.currentSentence ??
    record.sourceContext.paragraph ??
    record.word;
  const heading = record.sourceHeading
    ? escapeMarkdownInline(record.sourceHeading)
    : "（未找到标题）";
  const lines = [
    `<!-- wordharvest-record:v1:${metadataToken} -->`,
    `#### ${entryNumber}. ${record.anchor.link}`,
    "",
    `- 词性（Part of Speech）：${escapeMarkdownInline(explanation.partOfSpeech)}`,
    `- 中文（Chinese Meaning）：${escapeMarkdownInline(explanation.chineseMeaning)}`,
    `- 语境含义（Contextual Meaning）：${escapeMarkdownInline(explanation.contextualMeaning)}`,
    `- 解释（Explanation）：${escapeMarkdownInline(explanation.explanation)}`,
    `- 例句（Example）：${escapeMarkdownInline(explanation.example)}`,
    `- 例句翻译（Chinese Translation）：${escapeMarkdownInline(explanation.exampleTranslation)}`,
    `- 原文语境：${escapeMarkdownInline(context)}`,
    `- 原文标题：${heading}`,
    `- 原文来源：${record.anchor.link}`,
    `- 查询时间：${escapeMarkdownInline(record.queriedAt)}`,
  ];
  if (!record.anchor.exact) {
    lines.push("- 定位提示：此来源链接为非精确降级链接，无法保证定位到原段落。");
  }
  lines.push("<!-- /wordharvest-record -->");
  return lines.join("\n");
}

function appendEntryPreservingExisting(
  existingContent: string,
  entry: string,
): string {
  if (existingContent.length === 0) {
    return `${VOCABULARY_HEADER}\n\n${entry}\n`;
  }
  const separator = existingContent.endsWith("\n\n")
    ? ""
    : existingContent.endsWith("\n")
      ? "\n"
      : "\n\n";
  return existingContent + separator + entry + "\n";
}

export type VocabularyAppendPlan =
  | {
      kind: "append";
      content: string;
      entryNumber: number;
      existingRecords: number;
      dedupeKey: string;
    }
  | {
      kind: "duplicate";
      existingRecordId: string | null;
      existingRecords: number;
      dedupeKey: string;
    }
  | { kind: "error"; error: VocabularyIssue };

/**
 * Pure read-modify-write planning. Existing bytes are always a prefix of the
 * returned content; arbitrary user content outside our markers is untouched.
 */
export function planVocabularyAppend(
  existingContent: string,
  draft: VocabularyRecordDraft,
): VocabularyAppendPlan {
  const dedupeKey = computeVocabularyDedupeKey(draft.record);
  const parsed = parseVocabularyMarkdown(existingContent);
  if (parsed.issues.length > 0) {
    return {
      kind: "error",
      error: {
        code: "CORRUPT_VOCABULARY_METADATA",
        message:
          "生词库中存在损坏的插件元数据。为避免覆盖或重复，本次没有修改文件，请先修复或备份相关注释。",
      },
    };
  }

  const existing = parsed.records.find(
    (item) => computeVocabularyDedupeKey(item.record) === dedupeKey,
  );
  if (existing) {
    return {
      kind: "duplicate",
      existingRecordId: existing.record.recordId,
      existingRecords: parsed.records.length,
      dedupeKey,
    };
  }

  const entryNumber = parsed.records.length + 1;
  const entry = renderVocabularyEntry(
    draft.record,
    draft.explanation,
    entryNumber,
  );
  return {
    kind: "append",
    content: appendEntryPreservingExisting(existingContent, entry),
    entryNumber,
    existingRecords: parsed.records.length,
    dedupeKey,
  };
}
