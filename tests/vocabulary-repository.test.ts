import { describe, expect, it } from "vitest";
import { parseVocabularyMarkdown } from "../src/vocabulary/markdown";
import {
  resolveVocabularyPath,
  VocabularyRepository,
  type VocabularyVaultPort,
} from "../src/vocabulary/repository";
import {
  makeFallbackLink,
  makePreparedLink,
  makeSaveInput,
  makeSnapshot,
  sequentialRecordIds,
} from "./helpers/vocabulary-fixtures";

const fixedNow = () => new Date("2026-12-17T22:50:00.000Z");

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

class MemoryVaultPort implements VocabularyVaultPort {
  files = new Map<string, string>();
  folders = new Set<string>();
  activeProcesses = 0;
  maxActiveProcesses = 0;
  processDelayMs = 0;
  failCreateFolder = false;
  failCreateText = false;
  failProcess = false;

  async entryType(path: string): Promise<"file" | "folder" | "missing"> {
    if (this.files.has(path)) {
      return "file";
    }
    if (this.folders.has(path)) {
      return "folder";
    }
    return "missing";
  }

  async readText(path: string): Promise<string> {
    const text = this.files.get(path);
    if (text === undefined) {
      throw new Error("Missing file");
    }
    return text;
  }

  async processText(
    path: string,
    update: (current: string) => string,
  ): Promise<string> {
    const current = this.files.get(path);
    if (current === undefined) {
      throw new Error("Missing file");
    }
    this.activeProcesses += 1;
    this.maxActiveProcesses = Math.max(
      this.maxActiveProcesses,
      this.activeProcesses,
    );
    try {
      if (this.processDelayMs > 0) {
        await delay(this.processDelayMs);
      }
      if (this.failProcess) {
        throw new Error("Simulated process failure");
      }
      const next = update(current);
      this.files.set(path, next);
      return next;
    } finally {
      this.activeProcesses -= 1;
    }
  }

  async createFolder(folder: string): Promise<void> {
    if (this.failCreateFolder) {
      throw new Error("Simulated folder failure");
    }
    if (this.files.has(folder) || this.folders.has(folder)) {
      throw new Error("Folder already exists");
    }
    this.folders.add(folder);
  }

  async createText(path: string, content: string): Promise<void> {
    if (this.failCreateText) {
      throw new Error("Simulated create failure");
    }
    if (this.files.has(path) || this.folders.has(path)) {
      throw new Error("Target already exists");
    }
    this.files.set(path, content);
  }
}

function makeRepository(port: MemoryVaultPort) {
  return new VocabularyRepository(port, {
    createRecordId: sequentialRecordIds(),
    now: fixedNow,
  });
}

describe("vocabulary path validation", () => {
  it("uses the approved defaults and normalizes valid relative folders", () => {
    expect(resolveVocabularyPath()).toEqual({
      folder: "AI Vocabulary",
      fileName: "Vocabulary.md",
      path: "AI Vocabulary/Vocabulary.md",
    });
    expect(resolveVocabularyPath(" Notes\\Vocabulary ", "Words.md")).toEqual({
      folder: "Notes/Vocabulary",
      fileName: "Words.md",
      path: "Notes/Vocabulary/Words.md",
    });
  });

  it.each([
    ["../outside", "Vocabulary.md"],
    ["/absolute", "Vocabulary.md"],
    ["C:" + "\\absolute", "Vocabulary.md"],
    ["", "Vocabulary.md"],
    ["AI Vocabulary", "../Vocabulary.md"],
    ["AI Vocabulary", "nested/Vocabulary.md"],
    ["AI Vocabulary", "Vocabulary.txt"],
    ["AI Vocabulary", ".."],
  ])("rejects invalid folder/file pair %j / %j", (folder, fileName) => {
    expect(() => resolveVocabularyPath(folder, fileName)).toThrow();
  });
});

describe("VocabularyRepository save lifecycle", () => {
  it("creates the folder and file only for the first valid save", async () => {
    const port = new MemoryVaultPort();
    const repo = makeRepository(port);
    expect(port.files.size).toBe(0);
    expect(port.folders.size).toBe(0);

    const invalid = makeSaveInput({ explanation: { chineseMeaning: " " } });
    const invalidResult = await repo.save(invalid);
    expect(invalidResult.ok).toBe(false);
    expect(port.files.size).toBe(0);
    expect(port.folders.size).toBe(0);

    const result = await repo.save(makeSaveInput());
    expect(result.ok).toBe(true);
    if (result.ok && result.value.status === "saved") {
      expect(result.value).toMatchObject({
        createdFolder: true,
        createdFile: true,
        entryNumber: 1,
        exact: true,
        warning: null,
        vocabularyPath: "AI Vocabulary/Vocabulary.md",
      });
    } else {
      throw new Error("Expected a saved result");
    }
    expect(port.folders.has("AI Vocabulary")).toBe(true);
    const content = port.files.get("AI Vocabulary/Vocabulary.md");
    expect(content?.startsWith("# AI Vocabulary\n\n> ")).toBe(true);
    expect(content).toContain("<!-- aiv-record:v1:");
    expect(parseVocabularyMarkdown(content ?? "").records).toHaveLength(1);
  });

  it("appends a second distinct record and does not add a duplicate", async () => {
    const port = new MemoryVaultPort();
    const repo = makeRepository(port);
    const first = await repo.save(makeSaveInput());
    const afterFirst = port.files.get(repo.vocabularyPath);
    expect(first.ok).toBe(true);

    const duplicate = await repo.save(makeSaveInput());
    expect(duplicate.ok).toBe(true);
    if (duplicate.ok) {
      expect(duplicate.value.status).toBe("duplicate");
      if (duplicate.value.status === "duplicate") {
        expect(duplicate.value.existingRecordId).toBe("aiv-0000000000000001");
      }
    }
    expect(port.files.get(repo.vocabularyPath)).toBe(afterFirst);

    const otherSnapshot = makeSnapshot({ path: "articles/other.md" });
    const second = await repo.save(
      makeSaveInput({
        snapshot: otherSnapshot,
        sourceLink: makePreparedLink(otherSnapshot),
      }),
    );
    expect(second.ok).toBe(true);
    if (second.ok && second.value.status === "saved") {
      expect(second.value).toMatchObject({
        createdFolder: false,
        createdFile: false,
        entryNumber: 2,
      });
    }
    const finalText = port.files.get(repo.vocabularyPath) ?? "";
    expect(finalText.startsWith(afterFirst ?? "")).toBe(true);
    const parsed = parseVocabularyMarkdown(finalText);
    expect(parsed.issues).toEqual([]);
    expect(parsed.records.map((item) => item.record.sourcePath)).toEqual([
      "articles/demo.md",
      "articles/other.md",
    ]);
  });

  it("preserves pre-existing user content byte-for-byte", async () => {
    const port = new MemoryVaultPort();
    port.folders.add("AI Vocabulary");
    const existing = "# My own vocabulary thoughts\n\nDo not touch this **exact** text.";
    port.files.set("AI Vocabulary/Vocabulary.md", existing);
    const repo = makeRepository(port);
    const result = await repo.save(makeSaveInput());
    expect(result.ok).toBe(true);
    if (result.ok && result.value.status === "saved") {
      expect(result.value).toMatchObject({
        createdFolder: false,
        createdFile: false,
        entryNumber: 1,
      });
    }
    const after = port.files.get("AI Vocabulary/Vocabulary.md") ?? "";
    expect(after.startsWith(existing)).toBe(true);
    expect(after.slice(existing.length)).toMatch(/^\n\n<!-- aiv-record:v1:/u);
    expect(parseVocabularyMarkdown(after).records).toHaveLength(1);
  });

  it("refuses malformed metadata without changing a single byte", async () => {
    const port = new MemoryVaultPort();
    port.folders.add("AI Vocabulary");
    const broken = "User content\n<!-- aiv-record:v1:broken -->\nmissing end";
    port.files.set("AI Vocabulary/Vocabulary.md", broken);
    const result = await makeRepository(port).save(makeSaveInput());
    expect(!result.ok && result.error.code).toBe("CORRUPT_VOCABULARY_METADATA");
    expect(port.files.get("AI Vocabulary/Vocabulary.md")).toBe(broken);
  });

  it("refuses a folder occupying the target file path and a file occupying the folder path", async () => {
    const port = new MemoryVaultPort();
    const repo = makeRepository(port);
    port.folders.add(repo.vocabularyPath);
    const targetFolder = await repo.save(makeSaveInput());
    expect(!targetFolder.ok && targetFolder.error.code).toBe("TARGET_NOT_A_FILE");
    expect(port.files.size).toBe(0);

    const otherPort = new MemoryVaultPort();
    otherPort.files.set("AI Vocabulary", "I am a file, not a folder.");
    const otherRepo = makeRepository(otherPort);
    const folderIsFile = await otherRepo.save(makeSaveInput());
    expect(!folderIsFile.ok && folderIsFile.error.code).toBe("TARGET_NOT_A_FILE");
    expect(otherPort.files.size).toBe(1);
  });

  it("saves an explicitly non-exact fallback entry with a warning", async () => {
    const port = new MemoryVaultPort();
    const repo = makeRepository(port);
    const snapshot = makeSnapshot();
    const result = await repo.save(
      makeSaveInput({
        snapshot,
        sourceLink: makeFallbackLink(snapshot, "heading-fallback"),
      }),
    );
    expect(result.ok).toBe(true);
    if (result.ok && result.value.status === "saved") {
      expect(result.value.exact).toBe(false);
      expect(result.value.warning).toContain("非精确降级链接");
    }
    const content = port.files.get(repo.vocabularyPath) ?? "";
    expect(content).toContain("- 定位提示：此来源链接为非精确降级链接");
    const parsed = parseVocabularyMarkdown(content);
    expect(parsed.records[0]?.record.anchor.exact).toBe(false);
  });
});

describe("serialized saves and failure safety", () => {
  it("serializes concurrent saves and commits every distinct record", async () => {
    const port = new MemoryVaultPort();
    port.processDelayMs = 20;
    const repo = makeRepository(port);
    const snapshots = [
      makeSnapshot({ paragraphOffset: 20 }),
      makeSnapshot({ paragraphOffset: 200 }),
      makeSnapshot({ paragraphOffset: 400 }),
    ];
    const inputs = snapshots.map((snapshot, index) => {
      const blockId = `vocab-${(index + 1).toString(16).padStart(8, "0")}`;
      return makeSaveInput({
        snapshot,
        sourceLink: makePreparedLink(snapshot, blockId),
        explanation: { chineseMeaning: `含义 ${snapshot.paragraph?.range.fromOffset}` },
      });
    });

    const results = await Promise.all(inputs.map((input) => repo.save(input)));
    expect(results.every((result) => result.ok)).toBe(true);
    expect(
      results.every(
        (result) => result.ok && result.value.status === "saved",
      ),
    ).toBe(true);
    expect(port.maxActiveProcesses).toBe(1);
    const content = port.files.get(repo.vocabularyPath) ?? "";
    const parsed = parseVocabularyMarkdown(content);
    expect(parsed.issues).toEqual([]);
    expect(parsed.records).toHaveLength(3);
    const entryNumbers = results.map((result) =>
      result.ok && result.value.status === "saved"
        ? result.value.entryNumber
        : -1,
    );
    expect(entryNumbers).toEqual([1, 2, 3]);
  });

  it("saves once and reports a duplicate when two identical saves overlap", async () => {
    const port = new MemoryVaultPort();
    port.processDelayMs = 20;
    const repo = makeRepository(port);
    const [first, second] = await Promise.all([
      repo.save(makeSaveInput()),
      repo.save(makeSaveInput()),
    ]);
    expect(first.ok && first.value.status === "saved").toBe(true);
    expect(second.ok && second.value.status === "duplicate").toBe(true);
    if (first.ok && first.value.status === "saved" && second.ok && second.value.status === "duplicate") {
      expect(second.value.existingRecordId).toBe(first.value.recordId);
    }
    const parsed = parseVocabularyMarkdown(
      port.files.get(repo.vocabularyPath) ?? "",
    );
    expect(parsed.records).toHaveLength(1);
  });

  it("leaves no partial record after create failures and recovers for the next save", async () => {
    const port = new MemoryVaultPort();
    const repo = makeRepository(port);
    port.failCreateFolder = true;
    const folderFailure = await repo.save(makeSaveInput());
    expect(!folderFailure.ok && folderFailure.error.code).toBe(
      "VOCABULARY_WRITE_FAILED",
    );
    expect(port.files.size).toBe(0);
    expect(port.folders.size).toBe(0);

    port.failCreateFolder = false;
    port.failCreateText = true;
    const fileFailure = await repo.save(makeSaveInput());
    expect(!fileFailure.ok && fileFailure.error.code).toBe(
      "VOCABULARY_WRITE_FAILED",
    );
    expect(port.files.size).toBe(0);

    port.failCreateText = false;
    const recovered = await repo.save(makeSaveInput());
    expect(recovered.ok && recovered.value.status === "saved").toBe(true);
    const parsed = parseVocabularyMarkdown(
      port.files.get(repo.vocabularyPath) ?? "",
    );
    expect(parsed.issues).toEqual([]);
    expect(parsed.records).toHaveLength(1);
  });

  it("leaves an existing file unchanged when atomic processing fails", async () => {
    const port = new MemoryVaultPort();
    const repo = makeRepository(port);
    const first = await repo.save(makeSaveInput());
    expect(first.ok).toBe(true);
    const before = port.files.get(repo.vocabularyPath);
    port.failProcess = true;
    const otherSnapshot = makeSnapshot({ path: "articles/other.md" });
    const failed = await repo.save(
      makeSaveInput({
        snapshot: otherSnapshot,
        sourceLink: makePreparedLink(otherSnapshot),
      }),
    );
    expect(!failed.ok && failed.error.code).toBe("VOCABULARY_WRITE_FAILED");
    expect(port.files.get(repo.vocabularyPath)).toBe(before);

    port.failProcess = false;
    const retried = await repo.save(
      makeSaveInput({
        snapshot: otherSnapshot,
        sourceLink: makePreparedLink(otherSnapshot),
      }),
    );
    expect(retried.ok && retried.value.status === "saved").toBe(true);
    expect(
      parseVocabularyMarkdown(port.files.get(repo.vocabularyPath) ?? "")
        .records,
    ).toHaveLength(2);
  });
});
