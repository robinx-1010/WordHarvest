import type { WordExplanation } from "./types";

export type WordEntryDisplayFieldKey =
  | "partOfSpeech"
  | "chineseMeaning"
  | "englishMeaning"
  | "example";

export interface WordEntryDisplayField {
  key: WordEntryDisplayFieldKey;
  label: string;
  value: string;
  translation?: string;
}

export interface WordEntryDisplay {
  title: string;
  fields: readonly WordEntryDisplayField[];
}

/**
 * The single visible structure shared by the query panel and saved Markdown.
 * Five ordered items: word title, part of speech, Chinese meaning, English
 * definition, and an example with its translation on the following line.
 */
export function buildWordEntryDisplay(
  explanation: WordExplanation,
): WordEntryDisplay {
  return {
    title: explanation.english,
    fields: [
      {
        key: "partOfSpeech",
        label: "词性",
        value: explanation.partOfSpeech,
      },
      {
        key: "chineseMeaning",
        label: "中文含义",
        value: explanation.chineseMeaning,
      },
      {
        key: "englishMeaning",
        label: "英文释义",
        value: explanation.englishMeaning,
      },
      {
        key: "example",
        label: "例句",
        value: explanation.example,
        translation: explanation.exampleTranslation,
      },
    ],
  };
}
