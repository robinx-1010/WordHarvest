import {
  createSelectionIssue,
  type SelectionIssue,
} from "./types";

export interface ValidatedWord {
  /** The selected word as it appeared in the note, normalized to NFC. */
  text: string;
  /** A lowercase lookup form with apostrophe/hyphen variants normalized. */
  normalized: string;
  /** UTF-16 offsets inside the raw selected text. */
  start: number;
  end: number;
}

export type WordValidationResult =
  | { ok: true; value: ValidatedWord }
  | { ok: false; error: SelectionIssue };

const WORD_PATTERN =
  /[\p{Script=Latin}\p{M}]+(?:['’\-\u2010\u2011][\p{Script=Latin}\p{M}]+)*/gu;

/**
 * Produces a stable lookup form for a word without changing what is displayed.
 * This is only word normalization; duplicate-record handling comes later.
 */
export function normalizeEnglishWord(word: string): string {
  return word
    .normalize("NFC")
    .replaceAll("’", "'")
    .replaceAll(/[\u2010\u2011]/gu, "-")
    .toLowerCase();
}

export function validateEnglishWord(rawSelection: string): WordValidationResult {
  const matches = Array.from(rawSelection.matchAll(WORD_PATTERN));
  const charactersOutsideWords = rawSelection
    .replace(WORD_PATTERN, " ")
    .replaceAll("`", " ");

  if (/[\p{L}\p{N}\p{S}\p{M}]/u.test(charactersOutsideWords)) {
    return {
      ok: false,
      error: createSelectionIssue("UNSUPPORTED_TEXT"),
    };
  }

  if (matches.length === 0) {
    return {
      ok: false,
      error: createSelectionIssue(
        "EMPTY_SELECTION",
        rawSelection.trim().length === 0
          ? undefined
          : "选区中没有可识别的英文单词。",
      ),
    };
  }

  if (matches.length > 1) {
    return {
      ok: false,
      error: createSelectionIssue("PHRASE_OR_SENTENCE"),
    };
  }

  const match = matches[0];
  if (!match || match.index === undefined) {
    return {
      ok: false,
      error: createSelectionIssue("EMPTY_SELECTION"),
    };
  }

  const text = match[0].normalize("NFC");
  return {
    ok: true,
    value: {
      text,
      normalized: normalizeEnglishWord(text),
      start: match.index,
      end: match.index + match[0].length,
    },
  };
}
