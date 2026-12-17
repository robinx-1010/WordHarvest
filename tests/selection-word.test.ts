import { describe, expect, it } from "vitest";
import {
  normalizeEnglishWord,
  validateEnglishWord,
} from "../src/selection/word";

function expectAccepted(
  rawSelection: string,
  displayedText: string,
  normalizedText: string,
): void {
  const result = validateEnglishWord(rawSelection);
  if (!result.ok) {
    throw new Error(`Expected a word, received ${result.error.code}`);
  }

  const { value } = result;
  expect(value.text).toBe(displayedText);
  expect(value.normalized).toBe(normalizedText);
  expect(rawSelection.slice(value.start, value.end).normalize("NFC")).toBe(displayedText);
}

describe("English word validation", () => {
  it.each([
    ["ubiquitous", "ubiquitous", "ubiquitous"],
    ["Ubiquitous,", "Ubiquitous", "ubiquitous"],
    ['  "well-known"  ', "well-known", "well-known"],
    ["don't", "don't", "don't"],
    ["don’t", "don’t", "don't"],
    ["O'Brien", "O'Brien", "o'brien"],
    ["state-of-the-art", "state-of-the-art", "state-of-the-art"],
    ["(extraordinary),", "extraordinary", "extraordinary"],
    ["naïve", "naïve", "naïve"],
    ["well‑known", "well‑known", "well-known"],
    ["rock'n'roll", "rock'n'roll", "rock'n'roll"],
    ["“Resilient.”", "Resilient", "resilient"],
    ["`ubiquitous`", "ubiquitous", "ubiquitous"],
  ])("accepts %j and removes only surrounding punctuation", (raw, text, normalized) => {
    expectAccepted(raw, text, normalized);
  });

  it("returns the exact token offsets inside a padded selection", () => {
    const raw = '  "Ubiquitous,"  ';
    const result = validateEnglishWord(raw);
    if (!result.ok) {
      throw new Error(result.error.message);
    }
    expect(raw.slice(result.value.start, result.value.end)).toBe("Ubiquitous");
  });

  it.each([
    ["hello world", "PHRASE_OR_SENTENCE"],
    ["The technology has become ubiquitous.", "PHRASE_OR_SENTENCE"],
    ["Hello, world!", "PHRASE_OR_SENTENCE"],
    ["ubiquitous technology", "PHRASE_OR_SENTENCE"],
  ])("rejects phrase or sentence selection %j", (raw, code) => {
    const result = validateEnglishWord(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe(code);
      expect(result.error.message).toContain("单个英文单词");
    }
  });

  it.each(["你好", "hello世界", "hello123", "version 2", "hello 😀"])(
    "rejects non-English words, digits, or unsupported symbols: %j",
    (raw) => {
      const result = validateEnglishWord(raw);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("UNSUPPORTED_TEXT");
      }
    },
  );

  it.each(["", " \t\n ", "..."])("rejects an empty or punctuation-only selection %j", (raw) => {
    const result = validateEnglishWord(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("EMPTY_SELECTION");
    }
  });

  it("normalizes lookup forms without changing displayed case", () => {
    expect(normalizeEnglishWord("Don’t")).toBe("don't");
    expect(normalizeEnglishWord("WELL‑KNOWN")).toBe("well-known");
    const result = validateEnglishWord("Don’t");
    if (!result.ok) {
      throw new Error(result.error.message);
    }
    expect(result.value.text).toBe("Don’t");
    expect(result.value.normalized).toBe("don't");
  });
});
