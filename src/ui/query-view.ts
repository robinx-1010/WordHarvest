import { ItemView, type WorkspaceLeaf } from "obsidian";
import type {
  QueryController,
  QueryViewState,
} from "../query/query-controller";
import { buildWordEntryDisplay } from "../vocabulary/presentation";

export const QUERY_VIEW_TYPE = "wordharvest-query";

export class VocabularyQueryView extends ItemView {
  private unsubscribe: (() => void) | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly controller: QueryController,
  ) {
    super(leaf);
  }

  getViewType(): string {
    return QUERY_VIEW_TYPE;
  }

  getDisplayText(): string {
    return "AI 查词";
  }

  getIcon(): string {
    return "book-open";
  }

  async onOpen(): Promise<void> {
    this.unsubscribe = this.controller.subscribe(() => this.render());
    this.render();
  }

  async onClose(): Promise<void> {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.controller.reset();
    this.contentEl.empty();
  }

  private render(): void {
    const state = this.controller.state;
    const root = this.contentEl;
    root.empty();
    root.addClass("wordharvest-query-view");
    root.createEl("h2", { text: "AI 查词" });

    if (state.status === "idle") {
      root.createEl("p", {
        text:
          state.saveMessage ??
          "在编辑器中选中一个英文单词，右键选择「AI 查词」。",
        cls: "wordharvest-placeholder",
      });
      return;
    }

    const selectedWord =
      state.snapshot?.word.text ?? state.analysis?.explanation.english;
    if (
      (state.status === "loading" || state.status === "error") &&
      selectedWord
    ) {
      root.createEl("h3", {
        text: selectedWord,
        cls: "wordharvest-query-word",
      });
    }

    if (state.status === "loading") {
      const loading = root.createDiv({
        cls: "wordharvest-query-loading",
        attr: { role: "status", "aria-busy": "true" },
      });
      loading.createSpan({ cls: "wordharvest-spinner", attr: { "aria-hidden": "true" } });
      loading.createSpan({ text: "正在查询，请稍候…" });
      this.renderActions(root, state);
      return;
    }

    if (state.status === "error") {
      root.createDiv({
        cls: "wordharvest-error",
        text: state.error?.message ?? "查询失败，请稍后重试。",
        attr: { role: "alert" },
      });
      this.renderActions(root, state);
      return;
    }

    if (!state.analysis) {
      root.createEl("p", { text: "没有可显示的结果。" });
      return;
    }

    this.renderResult(root, state);
    this.renderSaveStatus(root, state);
    this.renderActions(root, state);
  }

  private renderResult(root: HTMLElement, state: QueryViewState): void {
    if (!state.analysis) {
      return;
    }
    const display = buildWordEntryDisplay(state.analysis.explanation);
    const result = root.createDiv({ cls: "wordharvest-result" });
    result.createEl("h3", {
      text: display.title,
      cls: "wordharvest-entry-title",
    });
    for (const displayField of display.fields) {
      const field = result.createDiv({ cls: "wordharvest-result-field" });
      field.createEl("h4", { text: displayField.label });
      field.createEl("p", { text: displayField.value });
      if (displayField.translation !== undefined) {
        field.createEl("p", {
          text: displayField.translation,
          cls: "wordharvest-example-translation",
        });
      }
    }
  }

  private renderSaveStatus(root: HTMLElement, state: QueryViewState): void {
    if (state.saveStatus === "idle" || !state.saveMessage) {
      return;
    }
    const cls =
      state.saveStatus === "error"
        ? "wordharvest-error wordharvest-save-status"
        : state.saveStatus === "saved"
          ? "wordharvest-save-status is-saved"
          : state.saveStatus === "duplicate"
            ? "wordharvest-save-status is-duplicate"
            : "wordharvest-save-status";
    root.createDiv({
      cls,
      text: state.saveMessage,
      attr:
        state.saveStatus === "error"
          ? { role: "alert" }
          : { role: "status" },
    });
    if (state.saveWarning) {
      root.createDiv({
        cls: "wordharvest-warning",
        text: state.saveWarning,
        attr: { role: "note" },
      });
    }
  }

  private renderActions(root: HTMLElement, state: QueryViewState): void {
    const actions = root.createDiv({ cls: "wordharvest-query-actions" });
    const save = actions.createEl("button", {
      text: state.saveStatus === "saving" ? "Saving…" : "Save",
      cls: "mod-cta wordharvest-save-button",
    });
    save.disabled =
      state.status !== "success" ||
      state.saveStatus === "saving" ||
      state.saveStatus === "saved" ||
      state.saveStatus === "duplicate";
    save.addEventListener("click", () => {
      void this.controller.save();
    });

    const cancel = actions.createEl("button", {
      text: "Cancel",
      cls: "wordharvest-cancel-button",
    });
    cancel.disabled = state.saveStatus === "saving";
    cancel.addEventListener("click", () => {
      this.controller.cancel();
    });
  }
}
