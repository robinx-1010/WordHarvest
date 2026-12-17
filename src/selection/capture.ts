import {
  extractSourceContext,
  positionAtOffset,
  type HeadingContext,
  type ParagraphContext,
  type SentenceContext,
} from "./context";
import {
  createSelectionIssue,
  type SelectionDirection,
  type SelectionIssue,
  type SourceFileIdentity,
  type SourcePosition,
  type SourceRange,
} from "./types";
import {
  validateEnglishWord,
  type ValidatedWord,
} from "./word";

export interface SelectionPositionLike {
  line: number;
  ch: number;
}

export interface EditorSelectionLike {
  anchor: SelectionPositionLike;
  head: SelectionPositionLike;
}

/**
 * The small, read-only subset of Obsidian's Editor used by this step.
 * Keeping this structural makes the capture logic testable without Obsidian.
 */
export interface SelectionEditorLike {
  getSelection(): string;
  getValue(): string;
  getCursor(side?: "from" | "to" | "head" | "anchor"): SelectionPositionLike;
  listSelections(): readonly EditorSelectionLike[];
  posToOffset(pos: SelectionPositionLike): number;
}

export interface CapturedWord extends ValidatedWord {
  range: SourceRange;
}

export interface SelectionSnapshot {
  file: SourceFileIdentity;
  direction: SelectionDirection;
  /** Exact text returned by Obsidian for the selection, including punctuation. */
  rawSelection: string;
  rawRange: SourceRange;
  word: CapturedWord;
  heading: HeadingContext | null;
  paragraph: ParagraphContext | null;
  sentences: SentenceContext | null;
}

export type SelectionCaptureResult =
  | { ok: true; value: SelectionSnapshot }
  | { ok: false; error: SelectionIssue };

function comparePositions(left: SelectionPositionLike, right: SelectionPositionLike): number {
  if (left.line !== right.line) {
    return left.line - right.line;
  }
  return left.ch - right.ch;
}

function copyPosition(position: SelectionPositionLike): SourcePosition {
  return { line: position.line, ch: position.ch };
}

export function captureSelection(
  editor: SelectionEditorLike,
  file: SourceFileIdentity | null,
): SelectionCaptureResult {
  const selections = editor.listSelections();
  if (selections.length > 1) {
    return { ok: false, error: createSelectionIssue("MULTIPLE_SELECTIONS") };
  }

  if (!file) {
    return { ok: false, error: createSelectionIssue("NO_ACTIVE_FILE") };
  }

  const anchor = copyPosition(editor.getCursor("anchor"));
  const head = copyPosition(editor.getCursor("head"));
  const direction: SelectionDirection =
    comparePositions(anchor, head) === 0
      ? "none"
      : comparePositions(anchor, head) < 0
        ? "forward"
        : "backward";

  const from = direction === "backward" ? head : anchor;
  const to = direction === "backward" ? anchor : head;
  const rawStartOffset = editor.posToOffset(from);
  const rawEndOffset = editor.posToOffset(to);
  const rawSelection = editor.getSelection();
  const wordResult = validateEnglishWord(rawSelection);

  if (!wordResult.ok) {
    return wordResult;
  }

  const source = editor.getValue();
  if (
    rawStartOffset < 0 ||
    rawEndOffset < rawStartOffset ||
    rawEndOffset > source.length ||
    source.slice(rawStartOffset, rawEndOffset) !== rawSelection
  ) {
    return { ok: false, error: createSelectionIssue("SELECTION_MISMATCH") };
  }

  const word = wordResult.value;
  const wordStartOffset = rawStartOffset + word.start;
  const wordEndOffset = rawStartOffset + word.end;
  const context = extractSourceContext(source, wordStartOffset, wordEndOffset);

  return {
    ok: true,
    value: {
      file: { path: file.path, name: file.name },
      direction,
      rawSelection,
      rawRange: {
        from,
        to,
        fromOffset: rawStartOffset,
        toOffset: rawEndOffset,
      },
      word: {
        ...word,
        range: {
          from: positionAtOffset(source, wordStartOffset),
          to: positionAtOffset(source, wordEndOffset),
          fromOffset: wordStartOffset,
          toOffset: wordEndOffset,
        },
      },
      heading: context.heading,
      paragraph: context.paragraph,
      sentences: context.sentences,
    },
  };
}
