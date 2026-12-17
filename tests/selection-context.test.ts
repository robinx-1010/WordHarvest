import { describe, expect, it } from "vitest";
import { extractSourceContext } from "../src/selection/context";

const article = [
  "# The Ubiquitous Age",
  "",
  "The technology has become",
  "ubiquitous in modern society.",
  "It shapes how we communicate. We rarely notice it.",
  "",
  "## Another section ##",
  "",
  "Another topic. A calmer example appears here.",
].join("\n");

function contextFor(source: string, word: string, occurrence = 0) {
  let start = -1;
  let from = 0;
  for (let index = 0; index <= occurrence; index += 1) {
    start = source.indexOf(word, from);
    from = start + word.length;
  }
  if (start < 0) {
    throw new Error(`Fixture does not contain ${word}`);
  }
  return extractSourceContext(source, start, start + word.length);
}

describe("source context extraction", () => {
  it("extracts a multi-line paragraph, nearest heading, and adjacent sentences", () => {
    const context = contextFor(article, "communicate");

    expect(context.heading).toEqual({
      text: "The Ubiquitous Age",
      level: 1,
      line: 0,
      startOffset: 0,
    });
    expect(context.paragraph?.text).toBe(
      [
        "The technology has become",
        "ubiquitous in modern society.",
        "It shapes how we communicate. We rarely notice it.",
      ].join("\n"),
    );
    expect(context.paragraph?.range.from).toEqual({ line: 2, ch: 0 });
    expect(context.paragraph?.range.to).toEqual({
      line: 4,
      ch: "It shapes how we communicate. We rarely notice it.".length,
    });
    expect(context.sentences).toEqual({
      previous: "The technology has become ubiquitous in modern society.",
      current: "It shapes how we communicate.",
      next: "We rarely notice it.",
    });
  });

  it("uses the nearest heading above the selection and strips closing hashes", () => {
    const context = contextFor(article, "calmer");

    expect(context.heading).toEqual({
      text: "Another section",
      level: 2,
      line: 6,
      startOffset: article.indexOf("## Another section"),
    });
    expect(context.paragraph?.text).toBe(
      "Another topic. A calmer example appears here.",
    );
    expect(context.sentences).toEqual({
      previous: "Another topic.",
      current: "A calmer example appears here.",
      next: null,
    });
  });

  it("ignores heading-like lines inside fenced code blocks", () => {
    const source = [
      "# Real heading",
      "",
      "Before.",
      "```md",
      "# Not a heading",
      "```",
      "After word here.",
      "",
      "# Later heading",
    ].join("\n");

    const context = contextFor(source, "word");
    expect(context.heading?.text).toBe("Real heading");
    expect(context.paragraph?.text).toBe("After word here.");
  });

  it("does not treat code-block contents as an ordinary paragraph", () => {
    const source = ["# Heading", "", "```", "code word here", "```"].join("\n");
    const context = contextFor(source, "word");
    expect(context.heading?.text).toBe("Heading");
    expect(context.paragraph).toBeNull();
    expect(context.sentences).toBeNull();
  });

  it("ignores frontmatter comments that look like headings", () => {
    const source = [
      "---",
      "# fake heading in frontmatter",
      "title: Demo",
      "---",
      "",
      "Target word here.",
    ].join("\n");

    const context = contextFor(source, "word");
    expect(context.heading).toBeNull();
    expect(context.paragraph?.text).toBe("Target word here.");
  });

  it("returns null heading when no heading precedes the selection", () => {
    const source = "A simple paragraph.";
    const context = contextFor(source, "simple");
    expect(context.heading).toBeNull();
    expect(context.paragraph?.text).toBe(source);
    expect(context.sentences).toEqual({
      previous: null,
      current: source,
      next: null,
    });
  });

  it("does not invent a paragraph around a heading", () => {
    const source = "# Word here";
    const context = contextFor(source, "Word");
    expect(context.heading?.text).toBe("Word here");
    expect(context.paragraph).toBeNull();
    expect(context.sentences).toBeNull();
  });
});
