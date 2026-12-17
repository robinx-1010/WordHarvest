import { describe, expect, it } from "vitest";
import {
  analyzeParagraph,
  collectBlockIds,
  createBlockIdInsertion,
  generateNewBlockId,
  relocateParagraph,
} from "../src/anchors/block-id";
import { positionAtOffset } from "../src/selection/context";
import type { SourceRange } from "../src/selection/types";

function rangeOf(source: string, text: string): SourceRange {
  const start = source.indexOf(text);
  if (start < 0) {
    throw new Error(`Fixture does not contain ${text}`);
  }
  const end = start + text.length;
  return {
    from: positionAtOffset(source, start),
    to: positionAtOffset(source, end),
    fromOffset: start,
    toOffset: end,
  };
}

describe("paragraph eligibility for automatic Block IDs", () => {
  it.each([
    "A plain paragraph.",
    "The first line continues\non a second line.",
    "This has **bold** and `inline code` inside.",
    "A mathematical term x^2 is not a block ID.",
  ])("accepts an ordinary paragraph: %j", (text) => {
    const analysis = analyzeParagraph(text);
    expect(analysis.isOrdinary).toBe(true);
    expect(analysis.kind).toBe("ordinary");
    expect(analysis.existingBlockId).toBeNull();
  });

  it.each([
    ["- first item", "list"],
    ["1. first item", "list"],
    ["- [ ] task", "list"],
    ["> quoted text", "blockquote"],
    ["> [!NOTE]\n> callout body", "blockquote"],
    ["| Term | Meaning |\n| --- | --- |\n| ubiquitous | everywhere |", "table"],
    ["```ts\nconst word = 1;\n```", "code"],
    ["    const word = 1;", "code"],
    ["# Heading", "heading"],
    ["Heading\n=======", "heading"],
    ["***", "thematic-break"],
    ["<div>word</div>", "html"],
    ["[^1]: footnote text", "footnote"],
    ["[ref]: https://example.com", "link-reference"],
    ["$$\nx=1\n$$", "other"],
    ["Broken anchor ^not_valid!", "other"],
  ])("rejects a non-ordinary block %j as %s", (text, kind) => {
    const analysis = analyzeParagraph(text);
    expect(analysis.isOrdinary).toBe(false);
    expect(analysis.kind).toBe(kind);
    expect(analysis.existingBlockId).toBeNull();
    expect(analysis.reason).toBeTruthy();
  });

  it("recognizes an existing Block ID at the end of an ordinary paragraph", () => {
    const analysis = analyzeParagraph("The **tool** is useful. ^existing-id");
    expect(analysis.isOrdinary).toBe(true);
    expect(analysis.existingBlockId).toBe("existing-id");
    expect(analysis.contentWithoutBlockId).toBe("The **tool** is useful.");
  });

  it("recognizes a multi-line paragraph's existing ID and preserves its casing", () => {
    const analysis = analyzeParagraph("First line\nSecond line ^MyBlock  ");
    expect(analysis.isOrdinary).toBe(true);
    expect(analysis.existingBlockId).toBe("MyBlock");
    expect(analysis.contentWithoutBlockId).toBe("First line\nSecond line");
  });

  it("does not treat x^2 as an existing Block ID", () => {
    const analysis = analyzeParagraph("The equation x^2 is simple.");
    expect(analysis.isOrdinary).toBe(true);
    expect(analysis.existingBlockId).toBeNull();
  });
});

describe("Block ID collection and generation", () => {
  it("collects existing IDs case-insensitively for collision checks", () => {
    const ids = collectBlockIds(
      ["One. ^Alpha", "- Two. ^beta", "Not an ID: ^not_valid!"].join("\n"),
    );
    expect(ids.has("alpha")).toBe(true);
    expect(ids.has("beta")).toBe(true);
    expect(ids.size).toBe(2);
  });

  it("generates the approved vocab-<short random> format", () => {
    const generated = generateNewBlockId(new Set());
    expect(generated).toMatch(/^vocab-[0-9a-f]{8}$/);
  });

  it("returns a candidate when it is unique and stops on a collision", () => {
    const makeCandidate = () => "vocab-deadbeef";
    expect(generateNewBlockId(new Set(), makeCandidate)).toBe(
      "vocab-deadbeef",
    );
    expect(
      generateNewBlockId(new Set(["vocab-deadbeef"]), makeCandidate),
    ).toBeNull();
    expect(
      generateNewBlockId(new Set(["Vocab-DEADBEEF"]), makeCandidate),
    ).toBeNull();
    expect(
      generateNewBlockId(new Set(), () => "wrong-prefix"),
    ).toBeNull();
  });
});

describe("minimal Block ID insertion", () => {
  it("appends one marker at the end of the last paragraph line", () => {
    const source = "Intro.\n\nFirst line\nsecond line.";
    const range = rangeOf(source, "First line\nsecond line.");
    const result = createBlockIdInsertion(source, range, "vocab-deadbeef");
    if (!result.ok) {
      throw new Error(result.error.message);
    }

    expect(result.value.updatedSource).toBe(
      "Intro.\n\nFirst line\nsecond line. ^vocab-deadbeef",
    );
    expect(result.value.insertion).toEqual({
      fromOffset: source.length,
      fromLine: 3,
      fromCh: "second line.".length,
      text: " ^vocab-deadbeef",
    });
    expect(
      result.value.updatedSource.slice(0, range.fromOffset),
    ).toBe(source.slice(0, range.fromOffset));
  });

  it("does not add a second separating space after trailing spaces", () => {
    const source = "Text.   ";
    const range = rangeOf(source, source);
    const result = createBlockIdInsertion(source, range, "vocab-deadbeef");
    if (!result.ok) {
      throw new Error(result.error.message);
    }
    expect(result.value.updatedSource).toBe("Text.   ^vocab-deadbeef");
    expect(result.value.insertion.text).toBe("^vocab-deadbeef");
  });

  it("refuses invalid ranges, invalid IDs, and collisions without changing source", () => {
    const source = "Text. ^vocab-deadbeef";
    const range = rangeOf(source, source);

    const invalidRange = createBlockIdInsertion(
      source,
      { ...range, fromOffset: -1 },
      "vocab-deadbeef",
    );
    expect(!invalidRange.ok && invalidRange.error.code).toBe(
      "INVALID_PARAGRAPH_RANGE",
    );

    const invalidId = createBlockIdInsertion(source, range, "bad");
    expect(!invalidId.ok && invalidId.error.code).toBe("INVALID_BLOCK_ID");

    const collision = createBlockIdInsertion(
      source,
      range,
      "vocab-deadbeef",
    );
    expect(!collision.ok && collision.error.code).toBe("BLOCK_ID_COLLISION");
  });
});

describe("relocating a paragraph before editing", () => {
  const paragraph = "The original paragraph stays intact.";

  it("keeps the captured range when the paragraph is unchanged there", () => {
    const range = rangeOf(paragraph, paragraph);
    const result = relocateParagraph(paragraph, range, paragraph);
    expect(result).toEqual({ ok: true, range, relocated: false });
  });

  it("finds the same paragraph after unrelated text shifts its offsets", () => {
    const range = rangeOf(paragraph, paragraph);
    const source = `A newly inserted line.\n\n${paragraph}`;
    const result = relocateParagraph(source, range, paragraph);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.relocated).toBe(true);
      expect(result.range.fromOffset).toBe(source.indexOf(paragraph));
      expect(result.range.toOffset).toBe(source.length);
    }
  });

  it("stops when the paragraph text changed", () => {
    const range = rangeOf(paragraph, paragraph);
    const result = relocateParagraph(
      "The original paragraph has changed.",
      range,
      paragraph,
    );
    expect(!result.ok && result.error.code).toBe("PARAGRAPH_CHANGED");
  });

  it("stops when text was appended inside the same paragraph after capture", () => {
    const range = rangeOf(paragraph, paragraph);
    const result = relocateParagraph(`${paragraph} changed`, range, paragraph);
    expect(!result.ok && result.error.code).toBe("PARAGRAPH_CHANGED");
  });

  it("stops when a continuation line extended the same paragraph", () => {
    const range = rangeOf(paragraph, paragraph);
    const result = relocateParagraph(
      `${paragraph}\nand this is a continuation line.`,
      range,
      paragraph,
    );
    expect(!result.ok && result.error.code).toBe("PARAGRAPH_CHANGED");
  });

  it("stops when more than one identical paragraph could be the original", () => {
    const range = rangeOf(paragraph, paragraph);
    const source = `A newly inserted line.\n\n${paragraph}\n\n${paragraph}`;
    const result = relocateParagraph(source, range, paragraph);
    expect(!result.ok && result.error.code).toBe("PARAGRAPH_AMBIGUOUS");
  });

  it("does not match an identical substring inside a larger paragraph", () => {
    const range = rangeOf(paragraph, paragraph);
    const source = `Intro.\n\nPrefix ${paragraph} suffix`;
    const result = relocateParagraph(source, range, paragraph);
    expect(!result.ok && result.error.code).toBe("PARAGRAPH_CHANGED");
  });
});
