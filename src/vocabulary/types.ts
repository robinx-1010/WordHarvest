import type {
  PreparedSourceLink,
  SourceLinkResolution,
} from "../anchors/types";
import type { SelectionSnapshot } from "../selection";

export interface WordExplanation {
  english: string;
  partOfSpeech: string;
  chineseMeaning: string;
  contextualMeaning: string;
  explanation: string;
  example: string;
  exampleTranslation: string;
}

export interface VocabularySaveInput {
  snapshot: SelectionSnapshot;
  sourceLink: PreparedSourceLink;
  explanation: WordExplanation;
  queriedAt?: string;
  language?: string;
  provider?: string;
  model?: string;
}

export interface StoredSourceContext {
  paragraph: string | null;
  previousSentence: string | null;
  currentSentence: string | null;
  nextSentence: string | null;
}

export interface StoredSourceAnchor {
  link: string;
  subpath: string;
  blockId: string | null;
  resolution: SourceLinkResolution;
  exact: boolean;
  /** Stable locator for exact blocks; explicitly best-effort for fallbacks. */
  locator: string;
}

export interface StoredVocabularyRecord {
  schemaVersion: 1;
  recordId: string;
  word: string;
  normalizedWord: string;
  sourcePath: string;
  sourceName: string;
  sourceHeading: string | null;
  sourceContext: StoredSourceContext;
  anchor: StoredSourceAnchor;
  queriedAt: string;
  language: string;
  provider: string | null;
  model: string | null;
}

export interface VocabularyRecordDraft {
  record: StoredVocabularyRecord;
  explanation: WordExplanation;
}

export type VocabularyErrorCode =
  | "INVALID_INPUT"
  | "WORD_MISMATCH"
  | "INVALID_SOURCE_LINK"
  | "INVALID_VOCABULARY_PATH"
  | "CORRUPT_VOCABULARY_METADATA"
  | "TARGET_NOT_A_FILE"
  | "VOCABULARY_WRITE_FAILED";

export interface VocabularyIssue {
  code: VocabularyErrorCode;
  message: string;
}

export interface SavedVocabularyEntry {
  status: "saved";
  recordId: string;
  dedupeKey: string;
  vocabularyPath: string;
  createdFolder: boolean;
  createdFile: boolean;
  entryNumber: number;
  exact: boolean;
  warning: string | null;
}

export interface DuplicateVocabularyEntry {
  status: "duplicate";
  existingRecordId: string | null;
  vocabularyPath: string;
  dedupeKey: string;
  message: string;
}

export type VocabularySaveSuccess =
  | SavedVocabularyEntry
  | DuplicateVocabularyEntry;

export type VocabularySaveResult =
  | { ok: true; value: VocabularySaveSuccess }
  | { ok: false; error: VocabularyIssue };
