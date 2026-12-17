import {
  TFile,
  resolveSubpath,
  type App,
  type CachedMetadata,
  type Editor,
  type MarkdownView,
} from "obsidian";
import type {
  ParagraphContext,
  SelectionSnapshot,
} from "../selection";
import type { SourceRange } from "../selection/types";
import {
  analyzeParagraph,
  collectBlockIds,
  createBlockIdInsertion,
  generateNewBlockId,
  relocateParagraph,
  type ParagraphAnchorAnalysis,
} from "./block-id";
import { confirmBlockIdAddition } from "./confirmation-modal";
import type { BlockIdPreferenceAccess } from "./preference";
import type {
  PreparedSourceLink,
  SourceLinkErrorCode,
  SourceLinkResult,
} from "./types";

const DEFAULT_VOCABULARY_PATH = "AI Vocabulary/Vocabulary.md";
const CACHE_TIMEOUT_MS = 2_500;
const CACHE_POLL_MS = 50;

export interface PrepareSourceLinkOptions {
  vocabularyPath?: string;
}

function failure(
  code: SourceLinkErrorCode,
  message: string,
): SourceLinkResult {
  return { ok: false, error: { code, message } };
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function success(value: PreparedSourceLink): SourceLinkResult {
  return { ok: true, value };
}

interface CurrentSource {
  editor: Editor | null;
  view: MarkdownView | null;
  text: string;
}

interface RelocatedParagraph {
  range: SourceRange;
  analysis: ParagraphAnchorAnalysis;
}

type VaultApplyOutcome =
  | { kind: "failed"; result: SourceLinkResult }
  | { kind: "existing"; blockId: string; range: SourceRange }
  | { kind: "applied"; blockId: string; range: SourceRange };

export class SourceLinkService {
  constructor(
    private readonly app: App,
    private readonly preference: BlockIdPreferenceAccess,
  ) {}

  async prepare(
    snapshot: SelectionSnapshot,
    options: PrepareSourceLinkOptions = {},
  ): Promise<SourceLinkResult> {
    const vocabularyPath =
      options.vocabularyPath ?? DEFAULT_VOCABULARY_PATH;
    const file = this.app.vault.getFileByPath(snapshot.file.path);
    if (!file) {
      return failure(
        "SOURCE_FILE_MISSING",
        "原文文件不存在或已移动，无法创建原文链接。",
      );
    }

    if (!snapshot.paragraph) {
      return this.buildFallbackLink(
        file,
        snapshot,
        vocabularyPath,
        "当前选区不在普通段落中（可能在标题或代码块等结构内），插件不会自动修改原文。",
        snapshot.paragraph,
      );
    }

    const access = await this.readCurrentSource(file);
    const relocated = this.relocateAndAnalyze(
      access.text,
      snapshot.paragraph,
    );
    if (!relocated.ok) {
      return relocated;
    }

    const { range, analysis } = relocated.value;
    if (analysis.isOrdinary && analysis.existingBlockId) {
      return this.buildBlockLink(
        file,
        snapshot,
        analysis.existingBlockId,
        range,
        "existing-block",
        false,
        vocabularyPath,
      );
    }

    if (!analysis.isOrdinary) {
      return this.buildFallbackLink(
        file,
        snapshot,
        vocabularyPath,
        `当前选区位于${analysis.reason ?? "非普通段落"}中，插件不会自动修改这类结构。`,
        snapshot.paragraph,
      );
    }

    let candidate: string | null = null;
    let preference = this.preference.value;

    if (preference === "unset") {
      candidate = generateNewBlockId(collectBlockIds(access.text));
      if (!candidate) {
        return failure(
          "BLOCK_ID_GENERATION_FAILED",
          "无法生成不冲突的 Block ID，本次没有修改原文。请重试。",
        );
      }

      const choice = await confirmBlockIdAddition(
        this.app,
        analysis.contentWithoutBlockId,
        candidate,
      );
      if (choice === "dismissed") {
        return failure(
          "BLOCK_ID_CONFIRMATION_DISMISSED",
          "已关闭确认框，本次不会添加 Block ID，也没有修改原文。",
        );
      }

      try {
        await this.preference.set(choice);
      } catch (error) {
        console.error(
          "AI Vocabulary Collector: failed to save Block ID preference",
          error,
        );
        return failure(
          "PREFERENCE_SAVE_FAILED",
          "无法保存你的选择，本次没有修改原文。请检查插件数据写入权限后重试。",
        );
      }
      preference = choice;
      if (choice === "deny") {
        return this.buildFallbackLink(
          file,
          snapshot,
          vocabularyPath,
          "你选择了不为原文添加 Block ID。",
          snapshot.paragraph,
        );
      }
    }

    if (preference === "deny") {
      return this.buildFallbackLink(
        file,
        snapshot,
        vocabularyPath,
        "你已选择不为普通段落添加 Block ID。",
        snapshot.paragraph,
      );
    }

    return this.addBlockIdAndLink(
      file,
      snapshot,
      vocabularyPath,
      candidate,
    );
  }

  private findOpenView(path: string): MarkdownView | null {
    const activeLeaf = this.app.workspace.activeLeaf;
    const leaves = this.app.workspace.getLeavesOfType("markdown");
    const orderedLeaves = activeLeaf
      ? [activeLeaf, ...leaves.filter((leaf) => leaf !== activeLeaf)]
      : leaves;

    for (const leaf of orderedLeaves) {
      const view = leaf.view as MarkdownView;
      if (view.file?.path === path && view.editor) {
        return view;
      }
    }
    return null;
  }

  private async readCurrentSource(file: TFile): Promise<CurrentSource> {
    const view = this.findOpenView(file.path);
    if (view) {
      return {
        editor: view.editor,
        view,
        text: view.editor.getValue(),
      };
    }
    return {
      editor: null,
      view: null,
      text: await this.app.vault.read(file),
    };
  }

  private relocateAndAnalyze(
    source: string,
    paragraph: ParagraphContext,
  ):
    | { ok: true; value: RelocatedParagraph }
    | {
        ok: false;
        error: { code: SourceLinkErrorCode; message: string };
      } {
    const relocated = relocateParagraph(
      source,
      paragraph.range,
      paragraph.text,
    );
    if (!relocated.ok) {
      return {
        ok: false,
        error: {
          code: relocated.error.code,
          message: relocated.error.message,
        },
      };
    }
    const paragraphText = source.slice(
      relocated.range.fromOffset,
      relocated.range.toOffset,
    );
    return {
      ok: true,
      value: {
        range: relocated.range,
        analysis: analyzeParagraph(paragraphText),
      },
    };
  }

  private async addBlockIdAndLink(
    file: TFile,
    snapshot: SelectionSnapshot,
    vocabularyPath: string,
    proposedCandidate: string | null,
  ): Promise<SourceLinkResult> {
    const access = await this.readCurrentSource(file);
    const relocated = this.relocateAndAnalyze(
      access.text,
      snapshot.paragraph as ParagraphContext,
    );
    if (!relocated.ok) {
      return { ok: false, error: relocated.error };
    }

    const { range, analysis } = relocated.value;
    if (analysis.existingBlockId) {
      return this.buildBlockLink(
        file,
        snapshot,
        analysis.existingBlockId,
        range,
        "existing-block",
        false,
        vocabularyPath,
      );
    }
    if (!analysis.isOrdinary) {
      return this.buildFallbackLink(
        file,
        snapshot,
        vocabularyPath,
        `原文在该段已经变成${analysis.reason ?? "非普通段落"}，插件不会自动修改它。`,
        snapshot.paragraph,
      );
    }

    if (access.editor) {
      if (access.editor.getValue() !== access.text) {
        return failure(
          "PARAGRAPH_CHANGED",
          "原文在准备期间发生了变化，请重新选择单词后查询。",
        );
      }

      const candidate =
        proposedCandidate ??
        generateNewBlockId(collectBlockIds(access.text));
      if (!candidate) {
        return failure(
          "BLOCK_ID_COLLISION",
          "生成的 Block ID 与原文冲突，本次没有修改原文。请重试。",
        );
      }

      const edit = createBlockIdInsertion(access.text, range, candidate);
      if (!edit.ok) {
        return failure(
          edit.error.code === "BLOCK_ID_COLLISION"
            ? "BLOCK_ID_COLLISION"
            : "SOURCE_UPDATE_FAILED",
          edit.error.message,
        );
      }

      try {
        const position = {
          line: edit.value.insertion.fromLine,
          ch: edit.value.insertion.fromCh,
        };
        access.editor.transaction(
          {
            changes: [
              {
                from: position,
                to: position,
                text: edit.value.insertion.text,
              },
            ],
          },
          "ai-vocabulary-collector",
        );
      } catch (error) {
        console.error(
          "AI Vocabulary Collector: failed to add Block ID in editor",
          error,
        );
        return failure(
          "SOURCE_UPDATE_FAILED",
          "无法写入原文编辑器，本次没有生成链接。请检查编辑器状态后重试。",
        );
      }

      if (access.editor.getValue() !== edit.value.updatedSource) {
        return failure(
          "SOURCE_UPDATE_FAILED",
          "原文写入后的内容与预期不一致，无法确认链接目标。",
        );
      }

      try {
        // The query panel can take focus away from the Markdown view. Its
        // current-mode cache can then lag behind the editor buffer, so save()
        // would write the old text and revert the insertion. Synchronize the
        // view with the exact text we just verified, then commit it explicitly.
        if (
          access.view &&
          access.view.getViewData() !== edit.value.updatedSource
        ) {
          access.view.setViewData(edit.value.updatedSource, false);
        }
        if (
          access.view &&
          (access.view.getViewData() !== edit.value.updatedSource ||
            access.view.editor.getValue() !== edit.value.updatedSource)
        ) {
          return failure(
            "SOURCE_UPDATE_FAILED",
            "原文视图未能与已验证的内容同步，无法确认链接目标。本次没有生成链接。",
          );
        }
        await access.view?.save();
      } catch (error) {
        console.error(
          "AI Vocabulary Collector: failed to sync or save the source after adding a Block ID",
          error,
        );
        return failure(
          "SOURCE_UPDATE_FAILED",
          "Block ID 已写入编辑器，但原文视图未能保存到磁盘，无法确认链接目标。请先手动保存原文，再检查原段落。",
        );
      }

      const updatedRange = this.rangeAfterInsertion(range, edit.value.insertion.text.length);
      return this.buildBlockLink(
        file,
        snapshot,
        candidate,
        updatedRange,
        "added-block",
        true,
        vocabularyPath,
      );
    }

    const outcomes: VaultApplyOutcome[] = [];
    let resultingText: string;
    try {
      resultingText = await this.app.vault.process(file, (data) => {
        const current = this.relocateAndAnalyze(data, snapshot.paragraph as ParagraphContext);
        if (!current.ok) {
          outcomes.push({
            kind: "failed",
            result: { ok: false, error: current.error },
          });
          return data;
        }

        const currentAnalysis = current.value.analysis;
        if (currentAnalysis.existingBlockId) {
          outcomes.push({
            kind: "existing",
            blockId: currentAnalysis.existingBlockId,
            range: current.value.range,
          });
          return data;
        }
        if (!currentAnalysis.isOrdinary) {
          outcomes.push({
            kind: "failed",
            result: failure(
              "SOURCE_UPDATE_FAILED",
              `原文在该段已经变成${currentAnalysis.reason ?? "非普通段落"}，本次没有修改原文。`,
            ),
          });
          return data;
        }

        const candidate =
          proposedCandidate ??
          generateNewBlockId(collectBlockIds(data));
        if (!candidate) {
          outcomes.push({
            kind: "failed",
            result: failure(
              "BLOCK_ID_COLLISION",
              "生成的 Block ID 与原文冲突，本次没有修改原文。请重试。",
            ),
          });
          return data;
        }

        const edit = createBlockIdInsertion(data, current.value.range, candidate);
        if (!edit.ok) {
          outcomes.push({
            kind: "failed",
            result: failure(
              edit.error.code === "BLOCK_ID_COLLISION"
                ? "BLOCK_ID_COLLISION"
                : "SOURCE_UPDATE_FAILED",
              edit.error.message,
            ),
          });
          return data;
        }

        outcomes.push({
          kind: "applied",
          blockId: candidate,
          range: this.rangeAfterInsertion(
            current.value.range,
            edit.value.insertion.text.length,
          ),
        });
        return edit.value.updatedSource;
      });
    } catch (error) {
      console.error(
        "AI Vocabulary Collector: failed to add Block ID to vault file",
        error,
      );
      return failure(
        "SOURCE_UPDATE_FAILED",
        "无法写入原文文件，本次没有生成链接。请检查文件访问权限后重试。",
      );
    }

    const outcome = outcomes[0];
    if (!outcome) {
      return failure(
        "SOURCE_UPDATE_FAILED",
        "没有完成原文写入，本次没有生成链接。",
      );
    }
    if (outcome.kind === "failed") {
      return outcome.result;
    }
    if (outcome.kind === "existing") {
      return this.buildBlockLink(
        file,
        snapshot,
        outcome.blockId,
        outcome.range,
        "existing-block",
        false,
        vocabularyPath,
      );
    }

    if (resultingText.length === 0) {
      return failure(
        "SOURCE_UPDATE_FAILED",
        "原文写入后为空，无法确认链接目标。",
      );
    }

    return this.buildBlockLink(
      file,
      snapshot,
      outcome.blockId,
      outcome.range,
      "added-block",
      true,
      vocabularyPath,
    );
  }

  private rangeAfterInsertion(
    range: SourceRange,
    insertedLength: number,
  ): SourceRange {
    return {
      ...range,
      toOffset: range.toOffset + insertedLength,
      to: {
        line: range.to.line,
        ch: range.to.ch + insertedLength,
      },
    };
  }

  private async buildBlockLink(
    file: TFile,
    snapshot: SelectionSnapshot,
    blockId: string,
    paragraphRange: SourceRange,
    resolution: "existing-block" | "added-block",
    modifiedSource: boolean,
    vocabularyPath: string,
  ): Promise<SourceLinkResult> {
    const subpath = `#^${blockId}`;
    const resolved = await this.waitForSubpath(
      file,
      subpath,
      "block",
      blockId,
    );
    if (!resolved) {
      return failure(
        "LINK_TARGET_UNRESOLVED",
        modifiedSource
          ? "Block ID 已写入，但 Obsidian 尚未确认链接目标。请不要重试保存，稍后重新检查原段落。"
          : "原文中的 Block ID 尚未被 Obsidian 识别为可链接目标，本次未生成链接。",
      );
    }

    const link = this.generateLink(
      file,
      subpath,
      snapshot.word.text,
      vocabularyPath,
    );
    if (!link) {
      return failure(
        "LINK_TARGET_UNRESOLVED",
        "无法生成或解析指向原段落的内部链接，本次没有返回可用链接。",
      );
    }

    return success({
      link,
      targetPath: snapshot.file.path,
      subpath,
      alias: snapshot.word.text,
      resolution,
      exact: true,
      modifiedSource,
      blockId,
      paragraphRange,
      warning: null,
    });
  }

  private async buildFallbackLink(
    file: TFile,
    snapshot: SelectionSnapshot,
    vocabularyPath: string,
    reason: string,
    paragraph: ParagraphContext | null,
  ): Promise<SourceLinkResult> {
    const cache = await this.waitForCache(file);
    if (!cache) {
      return failure(
        "LINK_TARGET_UNRESOLVED",
        "Obsidian 尚未建立原文文件的索引，无法验证降级链接。",
      );
    }

    let subpath = "";
    let headingLinkWorks = false;
    if (snapshot.heading) {
      const headingSubpath = `#${snapshot.heading.text}`;
      const heading = resolveSubpath(cache, headingSubpath);
      if (heading?.type === "heading") {
        subpath = headingSubpath;
        headingLinkWorks = true;
      }
    }

    const link = this.generateLink(
      file,
      subpath,
      snapshot.word.text,
      vocabularyPath,
    );
    if (!link) {
      return failure(
        "LINK_TARGET_UNRESOLVED",
        "无法生成可解析的降级链接，本次没有返回链接。",
      );
    }

    const warning = headingLinkWorks
      ? `${reason} 已生成标题级降级链接；原生点击只能到该标题，不能保证精确定位到原段落。`
      : `${reason} 没有可用的标题锚点，已生成文件级降级链接；无法定位到原段落。`;

    return success({
      link,
      targetPath: snapshot.file.path,
      subpath,
      alias: snapshot.word.text,
      resolution: headingLinkWorks ? "heading-fallback" : "file-fallback",
      exact: false,
      modifiedSource: false,
      blockId: null,
      paragraphRange: paragraph?.range ?? null,
      warning,
    });
  }

  private generateLink(
    file: TFile,
    subpath: string,
    alias: string,
    vocabularyPath: string,
  ): string | null {
    const destination = this.app.metadataCache.getFirstLinkpathDest(
      file.path,
      vocabularyPath,
    );
    if (!destination || destination.path !== file.path) {
      return null;
    }

    const link = this.app.fileManager.generateMarkdownLink(
      file,
      vocabularyPath,
      subpath || undefined,
      alias,
    );
    return link.trim().length > 0 ? link : null;
  }

  private async waitForCache(
    file: TFile,
  ): Promise<CachedMetadata | null> {
    const deadline = Date.now() + CACHE_TIMEOUT_MS;
    while (true) {
      const cache = this.app.metadataCache.getFileCache(file);
      if (cache) {
        return cache;
      }
      if (Date.now() >= deadline) {
        return null;
      }
      await delay(CACHE_POLL_MS);
    }
  }

  private async waitForSubpath(
    file: TFile,
    subpath: string,
    expectedType: "block" | "heading",
    expectedBlockId?: string,
  ): Promise<boolean> {
    const deadline = Date.now() + CACHE_TIMEOUT_MS;
    while (true) {
      const cache = this.app.metadataCache.getFileCache(file);
      if (cache) {
        const result = resolveSubpath(cache, subpath);
        if (
          result?.type === expectedType &&
          (expectedType !== "block" ||
            (result.type === "block" &&
              result.block.id.toLowerCase() ===
                (expectedBlockId ?? "").toLowerCase()))
        ) {
          return true;
        }
      }
      if (Date.now() >= deadline) {
        return false;
      }
      await delay(CACHE_POLL_MS);
    }
  }
}
