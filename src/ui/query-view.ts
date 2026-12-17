import { ItemView, type WorkspaceLeaf } from "obsidian";
import type {
  QueryController,
  QueryViewState,
} from "../query/query-controller";

export const QUERY_VIEW_TYPE = "ai-vocabulary-query";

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
    root.addClass("aiv-query-view");
    root.createEl("h2", { text: "AI 查词" });

    if (state.status === "idle") {
      root.createEl("p", {
        text:
          state.saveMessage ??
          "在编辑器中选中一个英文单词，右键选择「AI 查词」。",
        cls: "aiv-placeholder",
      });
      return;
    }

    if (state.snapshot) {
      this.renderSelection(root, state);
    }

    if (state.status === "loading") {
      const loading = root.createDiv({
        cls: "aiv-query-loading",
        attr: { role: "status", "aria-busy": "true" },
      });
      loading.createSpan({ cls: "aiv-spinner", attr: { "aria-hidden": "true" } });
      loading.createSpan({ text: "正在查询，请稍候…" });
      this.renderActions(root, state);
      return;
    }

    if (state.status === "error") {
      root.createDiv({
        cls: "aiv-error",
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

  private renderSelection(root: HTMLElement, state: QueryViewState): void {
    const snapshot = state.snapshot;
    if (!snapshot) {
      return;
    }
    const card = root.createDiv({ cls: "aiv-selection-card" });
    card.createDiv({ cls: "aiv-selection-label", text: "所选单词" });
    card.createEl("h3", { cls: "aiv-selected-word", text: snapshot.word.text });
    const meta = card.createDiv({ cls: "aiv-source-meta" });
    meta.createSpan({ text: snapshot.file.path });
    if (snapshot.heading) {
      meta.createSpan({ cls: "aiv-meta-separator", text: " · " });
      meta.createSpan({ text: snapshot.heading.text });
    }
    const context =
      snapshot.sentences?.current ||
      snapshot.paragraph?.text ||
      snapshot.rawSelection;
    const quote = card.createEl("blockquote", { cls: "aiv-context" });
    quote.setText(context);
  }

  private renderResult(root: HTMLElement, state: QueryViewState): void {
    if (!state.analysis) {
      return;
    }
    const analysis = state.analysis;
    const explanation = analysis.explanation;
    const result = root.createDiv({ cls: "aiv-result" });
    const top = result.createDiv({ cls: "aiv-result-topline" });
    top.createEl("h3", { text: explanation.english });
    top.createSpan({
      cls: "aiv-provider-badge",
      text: analysis.isMock
        ? "模拟数据（未调用真实模型）"
        : `${analysis.provider} · ${analysis.model}`,
    });
    if (analysis.isMock) {
      top.addClass("is-mock");
    }

    this.renderField(result, "Part of Speech", explanation.partOfSpeech);
    this.renderField(result, "Chinese Meaning", explanation.chineseMeaning);
    this.renderField(result, "Contextual Meaning", explanation.contextualMeaning);
    this.renderField(result, "Explanation", explanation.explanation);
    this.renderField(result, "Example", explanation.example);
    this.renderField(result, "例句翻译", explanation.exampleTranslation);
  }

  private renderField(
    container: HTMLElement,
    label: string,
    value: string,
  ): void {
    const field = container.createDiv({ cls: "aiv-result-field" });
    field.createEl("h4", { text: label });
    field.createEl("p", { text: value });
  }

  private renderSaveStatus(root: HTMLElement, state: QueryViewState): void {
    if (state.saveStatus === "idle" || !state.saveMessage) {
      return;
    }
    const cls =
      state.saveStatus === "error"
        ? "aiv-error aiv-save-status"
        : state.saveStatus === "saved"
          ? "aiv-save-status is-saved"
          : state.saveStatus === "duplicate"
            ? "aiv-save-status is-duplicate"
            : "aiv-save-status";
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
        cls: "aiv-warning",
        text: state.saveWarning,
        attr: { role: "note" },
      });
    }
  }

  private renderActions(root: HTMLElement, state: QueryViewState): void {
    const actions = root.createDiv({ cls: "aiv-query-actions" });
    const save = actions.createEl("button", {
      text: state.saveStatus === "saving" ? "Saving…" : "Save",
      cls: "mod-cta aiv-save-button",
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
      cls: "aiv-cancel-button",
    });
    cancel.disabled = state.saveStatus === "saving";
    cancel.addEventListener("click", () => {
      this.controller.cancel();
    });
  }
}
