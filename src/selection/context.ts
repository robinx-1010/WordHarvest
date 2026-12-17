import type {
  SourcePosition,
  SourceRange,
} from "./types";

export interface HeadingContext {
  text: string;
  level: number;
  /** Zero-based source line containing the heading. */
  line: number;
  startOffset: number;
}

export interface ParagraphContext {
  /** Raw Markdown slice for the paragraph, without surrounding blank lines. */
  text: string;
  range: SourceRange;
}

export interface SentenceContext {
  previous: string | null;
  current: string;
  next: string | null;
}

export interface SourceContext {
  heading: HeadingContext | null;
  paragraph: ParagraphContext | null;
  sentences: SentenceContext | null;
}

type LineKind = "text" | "blank" | "heading" | "fence" | "code" | "frontmatter";

interface SourceLine {
  index: number;
  start: number;
  end: number;
  text: string;
}

interface ClassifiedLine extends SourceLine {
  kind: LineKind;
  heading?: { text: string; level: number };
}

interface FenceState {
  marker: "`" | "~";
  length: number;
}

export function positionAtOffset(source: string, offset: number): SourcePosition {
  const boundedOffset = Math.max(0, Math.min(offset, source.length));
  let line = 0;
  let lineStart = 0;

  for (let index = 0; index < boundedOffset; index += 1) {
    if (source[index] === "\n") {
      line += 1;
      lineStart = index + 1;
    }
  }

  return { line, ch: boundedOffset - lineStart };
}

function splitLines(source: string): SourceLine[] {
  const lines: SourceLine[] = [];
  let start = 0;
  let index = 0;

  while (start <= source.length) {
    const newline = source.indexOf("\n", start);
    let end = newline === -1 ? source.length : newline;
    if (end > start && source[end - 1] === "\r") {
      end -= 1;
    }
    lines.push({ index, start, end, text: source.slice(start, end) });
    index += 1;
    if (newline === -1) {
      break;
    }
    start = newline + 1;
  }

  return lines;
}

function parseHeading(text: string): { text: string; level: number } | null {
  const match = /^ {0,3}(#{1,6})[ \t]+(.+?)[ \t]*$/.exec(text);
  if (!match) {
    return null;
  }

  const marker = match[1] ?? "";
  const headingText = (match[2] ?? "")
    .replace(/[ \t]+#+[ \t]*$/, "")
    .trim();
  if (!headingText) {
    return null;
  }

  return { text: headingText, level: marker.length };
}

function parseFenceOpening(text: string): FenceState | null {
  const match = /^ {0,3}(`{3,}|~{3,})/.exec(text);
  if (!match) {
    return null;
  }
  const markerText = match[1] ?? "";
  return {
    marker: markerText[0] === "~" ? "~" : "`",
    length: markerText.length,
  };
}

function isFenceClosing(text: string, fence: FenceState): boolean {
  const match = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(text);
  if (!match) {
    return false;
  }
  const markerText = match[1] ?? "";
  return markerText[0] === fence.marker && markerText.length >= fence.length;
}

function classifyLines(source: string): ClassifiedLine[] {
  const rawLines = splitLines(source);
  const lines: ClassifiedLine[] = rawLines.map((line) => ({
    ...line,
    kind: "text",
  }));

  let frontmatterEnd = -1;
  if (lines[0]?.text.trim() === "---") {
    for (let index = 1; index < lines.length; index += 1) {
      const trimmed = lines[index]?.text.trim();
      if (trimmed === "---" || trimmed === "...") {
        frontmatterEnd = index;
        break;
      }
    }
  }

  let fence: FenceState | null = null;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line) {
      continue;
    }

    if (index <= frontmatterEnd) {
      line.kind = "frontmatter";
      continue;
    }

    if (fence) {
      if (isFenceClosing(line.text, fence)) {
        line.kind = "fence";
        fence = null;
      } else {
        line.kind = "code";
      }
      continue;
    }

    const openingFence = parseFenceOpening(line.text);
    if (openingFence) {
      line.kind = "fence";
      fence = openingFence;
      continue;
    }

    if (line.text.trim().length === 0) {
      line.kind = "blank";
      continue;
    }

    const heading = parseHeading(line.text);
    if (heading) {
      line.kind = "heading";
      line.heading = heading;
    }
  }

  return lines;
}

function lineAtOffset(lines: ClassifiedLine[], offset: number): number {
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line && offset >= line.start && offset <= line.end) {
      return index;
    }
  }
  return Math.max(0, lines.length - 1);
}

function makeRange(source: string, startOffset: number, endOffset: number): SourceRange {
  return {
    from: positionAtOffset(source, startOffset),
    to: positionAtOffset(source, endOffset),
    fromOffset: startOffset,
    toOffset: endOffset,
  };
}

function findParagraph(
  source: string,
  lines: ClassifiedLine[],
  wordStartOffset: number,
): ParagraphContext | null {
  const selectedLine = lineAtOffset(lines, wordStartOffset);
  if (lines[selectedLine]?.kind !== "text") {
    return null;
  }

  let firstLine = selectedLine;
  let lastLine = selectedLine;

  while (firstLine > 0 && lines[firstLine - 1]?.kind === "text") {
    firstLine -= 1;
  }
  while (lastLine + 1 < lines.length && lines[lastLine + 1]?.kind === "text") {
    lastLine += 1;
  }

  const first = lines[firstLine];
  const last = lines[lastLine];
  if (!first || !last) {
    return null;
  }

  return {
    text: source.slice(first.start, last.end),
    range: makeRange(source, first.start, last.end),
  };
}

function cleanSentence(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function findSentenceContext(
  paragraphText: string,
  wordStartRelative: number,
  wordEndRelative: number,
): SentenceContext {
  // Keep offsets identical while preventing a soft line break in a Markdown
  // paragraph from being treated as a sentence boundary.
  const segmentationText = paragraphText.replace(/\s/g, " ");
  const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });
  const sentences = Array.from(segmenter.segment(segmentationText))
    .map((part) => ({ text: part.segment, index: part.index }))
    .filter((part) => part.text.trim().length > 0);

  const currentIndex = sentences.findIndex((sentence) => {
    const sentenceEnd = sentence.index + sentence.text.length;
    return wordStartRelative < sentenceEnd && wordEndRelative > sentence.index;
  });

  if (currentIndex === -1) {
    return {
      previous: null,
      current: cleanSentence(paragraphText),
      next: null,
    };
  }

  const current = sentences[currentIndex];
  const previous = sentences[currentIndex - 1];
  const next = sentences[currentIndex + 1];
  return {
    previous: previous ? cleanSentence(previous.text) : null,
    current: cleanSentence(current?.text ?? ""),
    next: next ? cleanSentence(next.text) : null,
  };
}

/**
 * Extracts context from the current editor text without changing it.
 * Offsets are UTF-16 offsets into the source, matching Obsidian's editor API.
 */
export function extractSourceContext(
  source: string,
  wordStartOffset: number,
  wordEndOffset: number,
): SourceContext {
  const lines = classifyLines(source);
  let heading: HeadingContext | null = null;

  for (const line of lines) {
    if (line.start > wordStartOffset) {
      break;
    }
    if (line.kind === "heading" && line.heading) {
      heading = {
        text: line.heading.text,
        level: line.heading.level,
        line: line.index,
        startOffset: line.start,
      };
    }
  }

  const paragraph = findParagraph(source, lines, wordStartOffset);
  const sentences = paragraph
    ? findSentenceContext(
        paragraph.text,
        wordStartOffset - paragraph.range.fromOffset,
        wordEndOffset - paragraph.range.fromOffset,
      )
    : null;

  return { heading, paragraph, sentences };
}
