import {
  DEFAULT_VOCABULARY_FILE,
  DEFAULT_VOCABULARY_FOLDER,
  buildVocabularyRecordDraft,
  planVocabularyAppend,
  type VocabularyAppendPlan,
} from "./markdown";
import type {
  VocabularyErrorCode,
  VocabularyRecordDraft,
  VocabularySaveInput,
  VocabularySaveResult,
} from "./types";

export interface VocabularyVaultPort {
  entryType(path: string): Promise<"file" | "folder" | "missing">;
  readText(path: string): Promise<string>;
  processText(
    path: string,
    update: (current: string) => string,
  ): Promise<string>;
  createFolder(folder: string): Promise<void>;
  createText(path: string, content: string): Promise<void>;
}

export interface VocabularyRepositoryOptions {
  folder?: string;
  fileName?: string;
  createRecordId?: () => string;
  now?: () => Date;
}

function failure(
  code: VocabularyErrorCode,
  message: string,
): VocabularySaveResult {
  return { ok: false, error: { code, message } };
}

function writeFailure(message?: string): VocabularySaveResult {
  return failure(
    "VOCABULARY_WRITE_FAILED",
    message ??
      "无法写入生词库，本次没有留下半条生词记录。请检查文件访问权限后重试。",
  );
}

function normalizeFolder(folder: string): string {
  const raw = folder.trim().replaceAll("\\", "/");
  if (
    raw.length === 0 ||
    raw.startsWith("/") ||
    /^[A-Za-z]:/u.test(raw)
  ) {
    throw new Error("Vocabulary folder must be a relative vault path.");
  }
  const segments = raw
    .split("/")
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0 && segment !== ".");
  if (
    segments.length === 0 ||
    segments.some(
      (segment) => segment === ".." || /[\0\r\n]/u.test(segment),
    )
  ) {
    throw new Error("Vocabulary folder contains an invalid path segment.");
  }
  return segments.join("/");
}

function normalizeFileName(fileName: string): string {
  const trimmed = fileName.trim();
  if (
    trimmed.length === 0 ||
    /[\\/\0\r\n]/u.test(trimmed) ||
    trimmed === "." ||
    trimmed === ".." ||
    !trimmed.toLowerCase().endsWith(".md")
  ) {
    throw new Error("Vocabulary file must be a valid Markdown file name.");
  }
  return trimmed;
}

export function resolveVocabularyPath(
  folder: string = DEFAULT_VOCABULARY_FOLDER,
  fileName: string = DEFAULT_VOCABULARY_FILE,
): { folder: string; fileName: string; path: string } {
  const normalizedFolder = normalizeFolder(folder);
  const normalizedFile = normalizeFileName(fileName);
  return {
    folder: normalizedFolder,
    fileName: normalizedFile,
    path: `${normalizedFolder}/${normalizedFile}`,
  };
}

/**
 * Serializes saves in this plugin instance and performs the duplicate check
 * again inside the atomic read-modify-write callback of the vault.
 */
export class VocabularyRepository {
  private readonly folder: string;
  private readonly path: string;
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly port: VocabularyVaultPort,
    private readonly options: VocabularyRepositoryOptions = {},
  ) {
    const resolved = resolveVocabularyPath(options.folder, options.fileName);
    this.folder = resolved.folder;
    this.path = resolved.path;
  }

  get vocabularyPath(): string {
    return this.path;
  }

  save(input: VocabularySaveInput): Promise<VocabularySaveResult> {
    const built = buildVocabularyRecordDraft(input, {
      createRecordId: this.options.createRecordId,
      now: this.options.now,
    });
    if (!built.ok) {
      return Promise.resolve({ ok: false, error: built.error });
    }

    const task = async (): Promise<VocabularySaveResult> => {
      try {
        return await this.persistDraft(built.value);
      } catch {
        return writeFailure();
      }
    };
    const operation = this.queue.then(task, task);
    this.queue = operation.then(
      () => undefined,
      () => undefined,
    );
    return operation;
  }

  private warning(draft: VocabularyRecordDraft): string | null {
    return draft.record.anchor.exact
      ? null
      : "该生词使用非精确降级链接；原文改动后可能无法定位到原段落。";
  }

  private async persistDraft(
    draft: VocabularyRecordDraft,
  ): Promise<VocabularySaveResult> {
    const kind = await this.port.entryType(this.path);
    if (kind === "folder") {
      return failure(
        "TARGET_NOT_A_FILE",
        "生词库目标路径目前是一个文件夹，无法写入生词文件，本次没有修改任何内容。",
      );
    }
    if (kind === "file") {
      return this.saveToExistingFile(draft);
    }

    const planned = planVocabularyAppend("", draft);
    if (planned.kind !== "append") {
      return planned.kind === "error"
        ? { ok: false, error: planned.error }
        : writeFailure("首次创建生词库时未能生成记录，请重试。");
    }

    let createdFolder = false;
    const folderKind = await this.port.entryType(this.folder);
    if (folderKind === "file") {
      return failure(
        "TARGET_NOT_A_FILE",
        "生词文件夹的位置被一个同名文件占用，无法创建生词文件，本次没有修改任何内容。",
      );
    }
    if (folderKind === "missing") {
      try {
        await this.port.createFolder(this.folder);
        createdFolder = true;
      } catch {
        return writeFailure(
          "无法创建生词文件夹，本次没有写入任何生词记录。请检查目标路径后重试。",
        );
      }
    }

    try {
      await this.port.createText(this.path, planned.content);
    } catch {
      return writeFailure(
        "无法创建生词文件，本次没有写入任何生词记录。若刚创建了空文件夹，可以安全忽略或稍后重试。",
      );
    }

    return {
      ok: true,
      value: {
        status: "saved",
        recordId: draft.record.recordId,
        dedupeKey: planned.dedupeKey,
        vocabularyPath: this.path,
        createdFolder,
        createdFile: true,
        entryNumber: planned.entryNumber,
        exact: draft.record.anchor.exact,
        warning: this.warning(draft),
      },
    };
  }

  private async saveToExistingFile(
    draft: VocabularyRecordDraft,
  ): Promise<VocabularySaveResult> {
    const outcomes: VocabularyAppendPlan[] = [];
    let resultingText: string;
    try {
      resultingText = await this.port.processText(this.path, (current) => {
        const plan = planVocabularyAppend(current, draft);
        outcomes.push(plan);
        return plan.kind === "append" ? plan.content : current;
      });
    } catch {
      return writeFailure();
    }

    const plan = outcomes[0];
    if (!plan) {
      return writeFailure("生词库保存没有完成，本次没有写入半条记录。");
    }
    if (plan.kind === "error") {
      return { ok: false, error: plan.error };
    }
    if (plan.kind === "duplicate") {
      return {
        ok: true,
        value: {
          status: "duplicate",
          existingRecordId: plan.existingRecordId,
          vocabularyPath: this.path,
          dedupeKey: plan.dedupeKey,
          message: "相同英文、原文文件和段落位置的记录已经存在，本次没有重复追加。",
        },
      };
    }
    if (resultingText !== plan.content) {
      return writeFailure(
        "生词库写入后的内容与预期不一致，无法确认记录完整，请检查文件。",
      );
    }

    return {
      ok: true,
      value: {
        status: "saved",
        recordId: draft.record.recordId,
        dedupeKey: plan.dedupeKey,
        vocabularyPath: this.path,
        createdFolder: false,
        createdFile: false,
        entryNumber: plan.entryNumber,
        exact: draft.record.anchor.exact,
        warning: this.warning(draft),
      },
    };
  }
}
