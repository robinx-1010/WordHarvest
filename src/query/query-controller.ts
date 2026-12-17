import { aiFailure } from "../ai/types";
import type {
  AiIssue,
  WordAnalysis,
  WordLookupContext,
  WordProvider,
} from "../ai/types";
import { parseWordExplanation } from "../ai/protocol";
import type {
  PreparedSourceLink,
  SourceLinkResult,
} from "../anchors/types";
import type {
  SelectionIssue,
  SelectionSnapshot,
} from "../selection";
import { normalizeEnglishWord } from "../selection/word";
import type {
  VocabularySaveInput,
  VocabularySaveResult,
} from "../vocabulary/types";

export type QueryStatus = "idle" | "loading" | "success" | "error";
export type QuerySaveStatus =
  | "idle"
  | "saving"
  | "saved"
  | "duplicate"
  | "error";

export interface QueryViewState {
  generation: number;
  status: QueryStatus;
  snapshot: SelectionSnapshot | null;
  language: string;
  analysis: WordAnalysis | null;
  queriedAt: string | null;
  error: AiIssue | SelectionIssue | null;
  saveStatus: QuerySaveStatus;
  saveMessage: string | null;
  saveWarning: string | null;
  sourceLink: PreparedSourceLink | null;
}

export interface QuerySettingsSnapshot {
  defaultLanguage: string;
  autoSave: boolean;
}

export type ProviderResolution =
  | { ok: true; value: WordProvider }
  | { ok: false; error: AiIssue };

export interface QueryControllerDependencies {
  getProvider(): ProviderResolution;
  getSettings(): QuerySettingsSnapshot;
  prepareSourceLink(snapshot: SelectionSnapshot): Promise<SourceLinkResult>;
  saveVocabulary(input: VocabularySaveInput): Promise<VocabularySaveResult>;
  now?: () => Date;
}

function initialState(generation: number): QueryViewState {
  return {
    generation,
    status: "idle",
    snapshot: null,
    language: "zh-CN",
    analysis: null,
    queriedAt: null,
    error: null,
    saveStatus: "idle",
    saveMessage: null,
    saveWarning: null,
    sourceLink: null,
  };
}

function lookupContext(
  snapshot: SelectionSnapshot,
  language: string,
): WordLookupContext {
  return {
    word: snapshot.word.text,
    language,
    heading: snapshot.heading?.text ?? null,
    paragraph: snapshot.paragraph?.text ?? null,
    currentSentence: snapshot.sentences?.current ?? null,
    previousSentence: snapshot.sentences?.previous ?? null,
    nextSentence: snapshot.sentences?.next ?? null,
  };
}

export class QueryController {
  private stateValue: QueryViewState = initialState(0);
  private generation = 0;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly dependencies: QueryControllerDependencies) {}

  get state(): QueryViewState {
    return this.stateValue;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  showCaptureError(issue: SelectionIssue): void {
    this.generation += 1;
    this.stateValue = {
      ...initialState(this.generation),
      status: "error",
      error: issue,
    };
    this.emit();
  }

  async start(snapshot: SelectionSnapshot): Promise<void> {
    const token = ++this.generation;
    const settings = this.dependencies.getSettings();
    this.stateValue = {
      ...initialState(token),
      status: "loading",
      snapshot,
      language: settings.defaultLanguage,
    };
    this.emit();

    let providerResolution: ProviderResolution;
    try {
      providerResolution = this.dependencies.getProvider();
    } catch {
      providerResolution = {
        ok: false,
        error: aiFailure("INVALID_CONFIG").error,
      };
    }
    if (!providerResolution.ok) {
      this.fail(token, providerResolution.error);
      return;
    }

    let rawResult;
    try {
      rawResult = await providerResolution.value.analyzeWord(
        lookupContext(snapshot, settings.defaultLanguage),
      );
    } catch {
      rawResult = aiFailure("BAD_RESPONSE", "查询失败，请稍后重试。");
    }
    if (token !== this.generation) {
      return;
    }
    if (!rawResult.ok) {
      this.fail(token, rawResult.error);
      return;
    }

    const analysis = this.validatedAnalysis(snapshot, rawResult.value);
    if (!analysis.ok) {
      this.fail(token, analysis.error);
      return;
    }
    const now = this.dependencies.now ?? (() => new Date());
    this.stateValue = {
      ...this.stateValue,
      status: "success",
      analysis: analysis.value,
      queriedAt: now().toISOString(),
      error: null,
    };
    this.emit();

    if (
      token === this.generation &&
      this.dependencies.getSettings().autoSave
    ) {
      await this.saveInternal(token);
    }
  }

  async save(): Promise<void> {
    const token = this.generation;
    await this.saveInternal(token);
  }

  cancel(): void {
    this.generation += 1;
    this.stateValue = {
      ...initialState(this.generation),
      saveMessage: "已取消，本次内容不会保存。",
    };
    this.emit();
  }

  reset(): void {
    this.generation += 1;
    this.stateValue = initialState(this.generation);
    this.emit();
  }

  private validatedAnalysis(
    snapshot: SelectionSnapshot,
    analysis: WordAnalysis,
  ): { ok: true; value: WordAnalysis } | { ok: false; error: AiIssue } {
    if (
      typeof analysis !== "object" ||
      analysis === null ||
      !analysis.explanation ||
      typeof analysis.provider !== "string" ||
      typeof analysis.model !== "string" ||
      typeof analysis.isMock !== "boolean"
    ) {
      return aiFailure("BAD_RESPONSE");
    }
    const parsed = parseWordExplanation(JSON.stringify(analysis.explanation));
    if (!parsed.ok) {
      return parsed;
    }
    if (
      normalizeEnglishWord(parsed.value.english) !==
      normalizeEnglishWord(snapshot.word.text)
    ) {
      return aiFailure("WORD_MISMATCH");
    }
    return {
      ok: true,
      value: { ...analysis, explanation: parsed.value },
    };
  }

  private fail(token: number, error: AiIssue | SelectionIssue): void {
    if (token !== this.generation) {
      return;
    }
    this.stateValue = {
      ...this.stateValue,
      status: "error",
      analysis: null,
      error,
      saveStatus: "idle",
      saveMessage: null,
    };
    this.emit();
  }

  private async saveInternal(token: number): Promise<void> {
    const state = this.stateValue;
    if (
      token !== this.generation ||
      state.status !== "success" ||
      !state.snapshot ||
      !state.analysis ||
      state.saveStatus === "saving" ||
      state.saveStatus === "saved" ||
      state.saveStatus === "duplicate"
    ) {
      return;
    }

    const snapshot = state.snapshot;
    const analysis = state.analysis;
    this.stateValue = {
      ...state,
      saveStatus: "saving",
      saveMessage: "正在准备原文链接并保存…",
      saveWarning: null,
    };
    this.emit();

    let linkResult: SourceLinkResult;
    try {
      linkResult = await this.dependencies.prepareSourceLink(snapshot);
    } catch {
      linkResult = {
        ok: false,
        error: {
          code: "SOURCE_UPDATE_FAILED",
          message: "准备原文链接时出错，本次没有保存生词。",
        },
      };
    }
    if (token !== this.generation) {
      return;
    }
    if (!linkResult.ok) {
      this.saveError(linkResult.error.message);
      return;
    }

    this.stateValue = { ...this.stateValue, sourceLink: linkResult.value };
    const now = this.dependencies.now ?? (() => new Date());
    const input: VocabularySaveInput = {
      snapshot,
      sourceLink: linkResult.value,
      explanation: analysis.explanation,
      queriedAt: state.queriedAt ?? now().toISOString(),
      language: state.language,
      provider: analysis.provider,
      model: analysis.model,
    };

    let result: VocabularySaveResult;
    try {
      result = await this.dependencies.saveVocabulary(input);
    } catch {
      result = {
        ok: false,
        error: {
          code: "VOCABULARY_WRITE_FAILED",
          message: "保存生词时出错，本次没有留下半条记录。",
        },
      };
    }
    if (token !== this.generation) {
      return;
    }
    if (!result.ok) {
      this.saveError(result.error.message);
      return;
    }
    if (result.value.status === "duplicate") {
      this.stateValue = {
        ...this.stateValue,
        saveStatus: "duplicate",
        saveMessage: "这个单词在相同原文段落中已经保存过，本次没有重复添加。",
      };
      this.emit();
      return;
    }

    this.stateValue = {
      ...this.stateValue,
      saveStatus: "saved",
      saveMessage: `已保存到 ${result.value.vocabularyPath}（第 ${result.value.entryNumber} 条）`,
      saveWarning: result.value.warning,
    };
    this.emit();
  }

  private saveError(message: string): void {
    this.stateValue = {
      ...this.stateValue,
      saveStatus: "error",
      saveMessage: message,
    };
    this.emit();
  }

  private emit(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (error) {
        console.error("AI Vocabulary Collector: query view listener failed", error);
      }
    }
  }
}
