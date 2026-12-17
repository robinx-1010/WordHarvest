import { TFolder, TFile, type App } from "obsidian";
import {
  VocabularyRepository,
  type VocabularyRepositoryOptions,
  type VocabularyVaultPort,
} from "./repository";

class ObsidianVocabularyVaultPort implements VocabularyVaultPort {
  constructor(private readonly app: App) {}

  async entryType(path: string): Promise<"file" | "folder" | "missing"> {
    const entry = this.app.vault.getAbstractFileByPath(path);
    if (!entry) {
      return "missing";
    }
    if (entry instanceof TFile) {
      return "file";
    }
    if (entry instanceof TFolder) {
      return "folder";
    }
    throw new Error("Unsupported vault entry type.");
  }

  async readText(path: string): Promise<string> {
    const file = this.requireFile(path);
    return this.app.vault.read(file);
  }

  async processText(
    path: string,
    update: (current: string) => string,
  ): Promise<string> {
    const file = this.requireFile(path);
    return this.app.vault.process(file, update);
  }

  async createFolder(folder: string): Promise<void> {
    await this.app.vault.createFolder(folder);
  }

  async createText(path: string, content: string): Promise<void> {
    await this.app.vault.create(path, content);
  }

  private requireFile(path: string): TFile {
    const entry = this.app.vault.getAbstractFileByPath(path);
    if (!(entry instanceof TFile)) {
      throw new Error("Vocabulary target is not a Markdown file.");
    }
    return entry;
  }
}

export function createObsidianVocabularyRepository(
  app: App,
  options: VocabularyRepositoryOptions = {},
): VocabularyRepository {
  return new VocabularyRepository(
    new ObsidianVocabularyVaultPort(app),
    options,
  );
}
