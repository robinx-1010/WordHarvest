import type { PreparedSourceLink } from "../../src/anchors/types";
import type { SelectionSnapshot } from "../../src/selection";
import { normalizeEnglishWord } from "../../src/selection/word";
import type {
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
    contextualMeaning: "在本文中表示这项技术已经融入日常生活的方方面面。",
    explanation: "用来形容某事物似乎到处都存在或非常普遍。",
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
