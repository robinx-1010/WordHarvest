import type { SourceRange } from "../selection/types";

export type BlockIdPreference = "unset" | "allow" | "deny";

export type SourceLinkResolution =
  | "existing-block"
  | "added-block"
  | "heading-fallback"
  | "file-fallback";

export interface PreparedSourceLink {
  link: string;
  targetPath: string;
  subpath: string;
  alias: string;
  resolution: SourceLinkResolution;
  exact: boolean;
  modifiedSource: boolean;
  blockId: string | null;
  paragraphRange: SourceRange | null;
  warning: string | null;
}

export type SourceLinkErrorCode =
  | "SOURCE_FILE_MISSING"
  | "PARAGRAPH_CHANGED"
  | "PARAGRAPH_AMBIGUOUS"
  | "BLOCK_ID_CONFIRMATION_DISMISSED"
  | "BLOCK_ID_GENERATION_FAILED"
  | "BLOCK_ID_COLLISION"
  | "SOURCE_UPDATE_FAILED"
  | "LINK_TARGET_UNRESOLVED"
  | "PREFERENCE_SAVE_FAILED";

export interface SourceLinkIssue {
  code: SourceLinkErrorCode;
  message: string;
}

export type SourceLinkResult =
  | { ok: true; value: PreparedSourceLink }
  | { ok: false; error: SourceLinkIssue };
