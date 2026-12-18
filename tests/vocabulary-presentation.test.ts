import { describe, expect, it } from "vitest";
import { buildWordEntryDisplay } from "../src/vocabulary/presentation";
import { makeExplanation } from "./helpers/vocabulary-fixtures";

describe("shared WordHarvest entry display", () => {
  it("defines one ordered structure for both the query panel and Markdown", () => {
    const display = buildWordEntryDisplay(makeExplanation());
    expect(display.title).toBe("ubiquitous");
    expect(display.fields.map(({ key, label }) => ({ key, label }))).toEqual([
      { key: "partOfSpeech", label: "词性" },
      { key: "chineseMeaning", label: "中文含义" },
      { key: "englishMeaning", label: "英文释义" },
      { key: "example", label: "例句" },
    ]);
    expect(display.fields[0]?.value).toBe("adjective");
    expect(display.fields[1]?.value).toBe("无处不在的；普遍存在的");
    expect(display.fields[2]?.value).toBe(
      "Seeming to be everywhere at the same time.",
    );
    expect(display.fields[3]).toMatchObject({
      value: "The technology has become ubiquitous in modern society.",
      translation: "这项技术在现代社会已经变得无处不在。",
    });
    expect(display.fields.slice(0, 3).every((field) => field.translation === undefined)).toBe(true);
  });

  it("exposes only the word plus the four approved field groups", () => {
    const display = buildWordEntryDisplay(makeExplanation());
    expect(display).not.toHaveProperty("provider");
    expect(display).not.toHaveProperty("model");
    expect(display).not.toHaveProperty("queriedAt");
    expect(display.fields.map((field) => field.label)).not.toContain("语境含义");
    expect(display.fields.map((field) => field.label)).not.toContain("原文语境");
    expect(Object.keys(display.fields[3] ?? {}).sort()).toEqual([
      "key",
      "label",
      "translation",
      "value",
    ]);
  });
});
