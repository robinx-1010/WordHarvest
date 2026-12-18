import type { PreparedSourceLink } from "../../src/anchors/types";
import type { SelectionSnapshot } from "../../src/selection";
import { normalizeEnglishWord } from "../../src/selection/word";
import type {
  StoredVocabularyRecordV1,
  StoredVocabularyRecordV2,
  VocabularySaveInput,
  WordExplanation,
} from "../../src/vocabulary/types";

export function makeSnapshot(
  options: { word?: string; path?: string; paragraphOffset?: number } = {},
): SelectionSnapshot {
  const word = options.word ?? "ubiquitous";
  const path = options.path ?? "articles/demo.md";
  const fileName = path.split("/").at(-1) ?? path;
  const paragraphText = `The ${word} tool is useful.`;
  const wordColumn = "The ".length;
  const offset = options.paragraphOffset ?? 20;
  const range = {
    from: { line: 2, ch: 0 },
    to: { line: 2, ch: paragraphText.length },
    fromOffset: offset,
    toOffset: offset + paragraphText.length,
  };
  return {
    file: { path, name: fileName },
    direction: "forward",
    rawSelection: word,
    rawRange: {
      from: { line: 2, ch: wordColumn },
      to: { line: 2, ch: wordColumn + word.length },
      fromOffset: offset + wordColumn,
      toOffset: offset + wordColumn + word.length,
    },
    word: {
      text: word,
      normalized: normalizeEnglishWord(word),
      start: 0,
      end: word.length,
      range: {
        from: { line: 2, ch: wordColumn },
        to: { line: 2, ch: wordColumn + word.length },
        fromOffset: offset + wordColumn,
        toOffset: offset + wordColumn + word.length,
      },
    },
    heading: {
      text: "Context",
      level: 2,
      line: 0,
      startOffset: 0,
    },
    paragraph: {
      text: paragraphText,
      range,
    },
    sentences: {
      previous: null,
      current: paragraphText,
      next: null,
    },
  };
}

export function makePreparedLink(
  snapshot: SelectionSnapshot,
  blockId = "vocab-aaaaaaaa",
): PreparedSourceLink {
  const basename = snapshot.file.name.replace(/\.md$/iu, "");
  return {
    link: `[[${basename}#^${blockId}|${snapshot.word.text}]]`,
    targetPath: snapshot.file.path,
    subpath: `#^${blockId}`,
    alias: snapshot.word.text,
    resolution: "added-block",
    exact: true,
    modifiedSource: false,
    blockId,
    paragraphRange: snapshot.paragraph?.range ?? null,
    warning: null,
  };
}

export function makeFallbackLink(
  snapshot: SelectionSnapshot,
  resolution: "heading-fallback" | "file-fallback",
): PreparedSourceLink {
  const basename = snapshot.file.name.replace(/\.md$/iu, "");
  const heading = snapshot.heading?.text;
  const subpath = resolution === "heading-fallback" && heading ? `#${heading}` : "";
  return {
    link:
      subpath.length > 0
        ? `[[${basename}${subpath}|${snapshot.word.text}]]`
        : `[[${basename}|${snapshot.word.text}]]`,
    targetPath: snapshot.file.path,
    subpath,
    alias: snapshot.word.text,
    resolution,
    exact: false,
    modifiedSource: false,
    blockId: null,
    paragraphRange: snapshot.paragraph?.range ?? null,
    warning: "这是非精确降级链接。",
  };
}

export function makeExplanation(
  overrides: Partial<WordExplanation> = {},
): WordExplanation {
  return {
    english: "ubiquitous",
    partOfSpeech: "adjective",
    chineseMeaning: "无处不在的；普遍存在的",
    englishMeaning: "Seeming to be everywhere at the same time.",
    example: "The technology has become ubiquitous in modern society.",
    exampleTranslation: "这项技术在现代社会已经变得无处不在。",
    ...overrides,
  };
}

export function makeSaveInput(
  options: {
    snapshot?: SelectionSnapshot;
    sourceLink?: PreparedSourceLink;
    explanation?: Partial<WordExplanation>;
    queriedAt?: string;
    language?: string;
    provider?: string;
    model?: string;
  } = {},
): VocabularySaveInput {
  const snapshot = options.snapshot ?? makeSnapshot();
  return {
    snapshot,
    sourceLink: options.sourceLink ?? makePreparedLink(snapshot),
    explanation: {
      ...makeExplanation(),
      english: snapshot.word.text,
      ...options.explanation,
    },
    ...(options.queriedAt ? { queriedAt: options.queriedAt } : {}),
    ...(options.language ? { language: options.language } : {}),
    ...(options.provider ? { provider: options.provider } : {}),
    ...(options.model ? { model: options.model } : {}),
  };
}

export function sequentialRecordIds(): () => string {
  let value = 0;
  return () => {
    value += 1;
    return `wordharvest-${value.toString(16).padStart(16, "0")}`;
  };
}

/** Builds the pre-v2 hidden record and visible body for compatibility tests. */
export function makeLegacyV1Entry(
  record: StoredVocabularyRecordV2,
  oldVisibleNote = "旧版词条正文必须原样保留。",
): string {
  const legacyRecord: StoredVocabularyRecordV1 = {
    schemaVersion: 1,
    recordId: record.recordId,
    word: record.word,
    normalizedWord: record.normalizedWord,
    sourcePath: record.sourcePath,
    anchor: record.anchor,
    sourceName: record.sourcePath.split("/").at(-1) ?? record.sourcePath,
    sourceHeading: "Context",
    sourceContext: {
      paragraph: "The ubiquitous tool is useful.",
      previousSentence: null,
      currentSentence: "The ubiquitous tool is useful.",
      nextSentence: null,
    },
    queriedAt: "2026-12-17T14:50:00.000Z",
    language: "zh-CN",
    provider: "mock",
    model: "mock-word-model",
  };
  const token = Buffer.from(JSON.stringify(legacyRecord), "utf8").toString(
    "base64",
  );
  return [
    `<!-- wordharvest-record:v1:${token} -->`,
    `#### 1. ${record.anchor.link}`,
    "",
    "- 词性（Part of Speech）：adjective",
    "- 中文（Chinese Meaning）：旧版中文含义",
    "- 语境含义（Contextual Meaning）：旧版语境含义",
    "- 解释（Explanation）：旧版解释",
    "- 例句（Example）：Old example sentence.",
    "- 例句翻译（Chinese Translation）：旧版例句翻译",
    `- 原文语境：${oldVisibleNote}`,
    "- 原文标题：旧版标题",
    `- 原文来源：${record.anchor.link}`,
    "- 查询时间：2026-12-17T14:50:00.000Z",
    "<!-- /wordharvest-record -->",
  ].join("\n");
}
