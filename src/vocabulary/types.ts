import type {
  PreparedSourceLink,
  SourceLinkResolution,
} from "../anchors/types";
import type { SelectionSnapshot } from "../selection";

export interface WordExplanation {
  english: string;
  partOfSpeech: string;
  chineseMeaning: string;
  englishMeaning: string;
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

interface StoredVocabularyRecordBase {
  recordId: string;
  word: string;
  normalizedWord: string;
  sourcePath: string;
  anchor: StoredSourceAnchor;
}

/** Legacy metadata, kept only so old records remain readable and deduplicable. */
export interface StoredVocabularyRecordV1 extends StoredVocabularyRecordBase {
  schemaVersion: 1;
  sourceName: string;
  sourceHeading: string | null;
  sourceContext: StoredSourceContext;
  queriedAt: string;
  language: string;
  provider: string | null;
  model: string | null;
}

/** Lean metadata for new saves: identifiers, dedupe fields and the source anchor. */
export interface StoredVocabularyRecordV2 extends StoredVocabularyRecordBase {
  schemaVersion: 2;
}

export type StoredVocabularyRecord =
  | StoredVocabularyRecordV1
  | StoredVocabularyRecordV2;

export interface VocabularyRecordDraft {
  record: StoredVocabularyRecordV2;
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
