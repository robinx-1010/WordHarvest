import { describe, expect, it } from "vitest";
import {
  captureSelection,
  type EditorSelectionLike,
  type SelectionEditorLike,
} from "../src/selection/capture";
import { positionAtOffset } from "../src/selection/context";
import type { SourcePosition } from "../src/selection/types";

function offsetAtPosition(source: string, position: SourcePosition): number {
  let lineStart = 0;
  for (let line = 0; line < position.line; line += 1) {
    const newline = source.indexOf("\n", lineStart);
    if (newline === -1) {
      throw new Error("Line is outside the fixture.");
    }
    lineStart = newline + 1;
  }
  return lineStart + position.ch;
}

class FakeEditor implements SelectionEditorLike {
  private anchor: SourcePosition;
  private head: SourcePosition;
  private readonly extraSelections: EditorSelectionLike[];

  constructor(
    readonly value: string,
    anchorOffset: number,
    headOffset: number,
    extraSelections: EditorSelectionLike[] = [],
  ) {
    this.anchor = positionAtOffset(value, anchorOffset);
    this.head = positionAtOffset(value, headOffset);
    this.extraSelections = extraSelections;
  }

  get anchorPosition(): SourcePosition {
    return { ...this.anchor };
  }

  get headPosition(): SourcePosition {
    return { ...this.head };
  }

  getValue(): string {
    return this.value;
  }

  getSelection(): string {
    const start = Math.min(offsetAtPosition(this.value, this.anchor), offsetAtPosition(this.value, this.head));
    const end = Math.max(offsetAtPosition(this.value, this.anchor), offsetAtPosition(this.value, this.head));
    return this.value.slice(start, end);
  }

  getCursor(side?: "from" | "to" | "head" | "anchor"): SourcePosition {
    const forward = offsetAtPosition(this.value, this.anchor) <= offsetAtPosition(this.value, this.head);
    if (side === "anchor") {
      return { ...this.anchor };
    }
    if (side === "from") {
      return { ...(forward ? this.anchor : this.head) };
    }
    if (side === "to") {
      return { ...(forward ? this.head : this.anchor) };
    }
    return { ...this.head };
  }

  listSelections(): readonly EditorSelectionLike[] {
    return [{ anchor: { ...this.anchor }, head: { ...this.head } }, ...this.extraSelections];
  }

  posToOffset(position: SourcePosition): number {
    return offsetAtPosition(this.value, position);
  }
}

class MismatchEditor extends FakeEditor {
  override getSelection(): string {
    return "different";
  }
}

const demoFile = { path: "articles/demo.md", name: "demo.md" };

describe("selection capture", () => {
  it("captures a forward selection with word range, context, and file identity", () => {
    const source =
      "# A heading\n\nBefore word. The ubiquitous tool works. After sentence.\n\nLast.";
    const start = source.indexOf("ubiquitous");
    const end = start + "ubiquitous".length;
    const editor = new FakeEditor(source, start, end);

    const result = captureSelection(editor, demoFile);
    if (!result.ok) {
      throw new Error(result.error.message);
    }
    const snapshot = result.value;

    expect(snapshot.file).toEqual(demoFile);
    expect(snapshot.direction).toBe("forward");
    expect(snapshot.rawSelection).toBe("ubiquitous");
    expect(snapshot.rawRange).toEqual({
      from: { line: 2, ch: 17 },
      to: { line: 2, ch: 27 },
      fromOffset: start,
      toOffset: end,
    });
    expect(snapshot.word).toMatchObject({
      text: "ubiquitous",
      normalized: "ubiquitous",
      range: {
        fromOffset: start,
        toOffset: end,
        from: { line: 2, ch: 17 },
        to: { line: 2, ch: 27 },
      },
    });
    expect(snapshot.heading?.text).toBe("A heading");
    expect(snapshot.paragraph?.text).toBe(
      "Before word. The ubiquitous tool works. After sentence.",
    );
    expect(snapshot.sentences).toEqual({
      previous: "Before word.",
      current: "The ubiquitous tool works.",
      next: "After sentence.",
    });
    expect(editor.value).toBe(source);
    expect(editor.getSelection()).toBe("ubiquitous");
  });

  it("normalizes a backward selection while recording its original direction", () => {
    const source = "The ubiquitous tool.";
    const start = source.indexOf("ubiquitous");
    const editor = new FakeEditor(source, start + 10, start);

    const result = captureSelection(editor, demoFile);
    if (!result.ok) {
      throw new Error(result.error.message);
    }

    expect(result.value.direction).toBe("backward");
    expect(result.value.rawRange.fromOffset).toBe(start);
    expect(result.value.rawRange.toOffset).toBe(start + 10);
    expect(result.value.word.text).toBe("ubiquitous");
    expect(result.value.word.range.fromOffset).toBe(start);
    expect(result.value.paragraph?.text).toBe(source);
  });

  it("keeps surrounding punctuation raw but points the word range at the token", () => {
    const source = 'A "ubiquitous," tool.';
    const rawSelection = '"ubiquitous,"';
    const selectionStart = source.indexOf(rawSelection);
    const editor = new FakeEditor(
      source,
      selectionStart,
      selectionStart + rawSelection.length,
    );

    const result = captureSelection(editor, demoFile);
    if (!result.ok) {
      throw new Error(result.error.message);
    }

    const wordStart = source.indexOf("ubiquitous");
    expect(result.value.rawSelection).toBe(rawSelection);
    expect(result.value.word.text).toBe("ubiquitous");
    expect(result.value.word.range.fromOffset).toBe(wordStart);
    expect(result.value.word.range.toOffset).toBe(wordStart + 10);
  });

  it("returns explicit issues for empty selection, missing file, and multiple selections", () => {
    const source = "One word here.";
    const empty = captureSelection(new FakeEditor(source, 4, 4), demoFile);
    expect(!empty.ok && empty.error.code).toBe("EMPTY_SELECTION");

    const validEditor = new FakeEditor(source, 0, 3);
    const noFile = captureSelection(validEditor, null);
    expect(!noFile.ok && noFile.error.code).toBe("NO_ACTIVE_FILE");

    const multi = captureSelection(
      new FakeEditor(source, 0, 3, [
        { anchor: { line: 0, ch: 4 }, head: { line: 0, ch: 8 } },
      ]),
      demoFile,
    );
    expect(!multi.ok && multi.error.code).toBe("MULTIPLE_SELECTIONS");
  });

  it("propagates phrase/sentence and non-English validation errors", () => {
    const sentence = "The technology is ubiquitous.";
    const phraseResult = captureSelection(
      new FakeEditor(sentence, 0, sentence.length),
      demoFile,
    );
    expect(!phraseResult.ok && phraseResult.error.code).toBe("PHRASE_OR_SENTENCE");

    const chinese = "这是 ubiquitous";
    const chineseStart = chinese.indexOf("这是");
    const nonEnglish = captureSelection(
      new FakeEditor(chinese, chineseStart, chineseStart + 2),
      demoFile,
    );
    expect(!nonEnglish.ok && nonEnglish.error.code).toBe("UNSUPPORTED_TEXT");
  });

  it("rejects a selection that does not match the current source text", () => {
    const source = "The ubiquitous tool.";
    const start = source.indexOf("ubiquitous");
    const result = captureSelection(
      new MismatchEditor(source, start, start + 10),
      demoFile,
    );
    expect(!result.ok && result.error.code).toBe("SELECTION_MISMATCH");
  });
});
