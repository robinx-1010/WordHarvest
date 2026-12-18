import { describe, expect, it, vi } from "vitest";
import { aiFailure } from "../src/ai/types";
import type {
  WordAnalysis,
  WordAnalysisResult,
  WordLookupContext,
  WordProvider,
} from "../src/ai/types";
import type { SourceLinkResult } from "../src/anchors/types";
import { QueryController, type QueryControllerDependencies } from "../src/query/query-controller";
import type { SelectionSnapshot } from "../src/selection";
import type {
  VocabularySaveInput,
  VocabularySaveResult,
} from "../src/vocabulary/types";
import {
  makeExplanation,
  makePreparedLink,
  makeSaveInput,
  makeSnapshot,
} from "./helpers/vocabulary-fixtures";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function analysisFor(word: string, override: Partial<WordAnalysis> = {}): WordAnalysis {
  return {
    explanation: makeExplanation({
      english: word,
      chineseMeaning: `含义-${word}`,
    }),
    provider: "mock",
    model: "local-mock",
    isMock: true,
    ...override,
  };
}

function immediateProvider(
  calls: WordLookupContext[] = [],
  analyze?: (input: WordLookupContext) => Promise<WordAnalysisResult>,
): WordProvider {
  return {
    id: "test",
    analyzeWord: async (input) => {
      calls.push(input);
      if (analyze) {
        return analyze(input);
      }
      return { ok: true, value: analysisFor(input.word) };
    },
  };
}

function savedResult(input: VocabularySaveInput): VocabularySaveResult {
  return {
    ok: true,
    value: {
      status: "saved",
      recordId: "wordharvest-1111111111111111",
      dedupeKey: JSON.stringify([
        input.snapshot.word.normalized,
        input.snapshot.file.path,
        "block:vocab-aaaaaaaa",
      ]),
      vocabularyPath: "WordHarvest/Vocabulary.md",
      createdFolder: false,
      createdFile: false,
      entryNumber: 1,
      exact: true,
      warning: null,
    },
  };
}

function makeHarness(
  overrides: Partial<{
    provider: WordProvider | null;
    providerResolution: ReturnType<typeof aiFailure> | null;
    autoSave: boolean;
    prepareSourceLink: (snapshot: SelectionSnapshot) => Promise<SourceLinkResult>;
    saveVocabulary: (input: VocabularySaveInput) => Promise<VocabularySaveResult>;
  }> = {},
) {
  const snapshot = makeSnapshot();
  const calls: WordLookupContext[] = [];
  const provider = overrides.provider === undefined ? immediateProvider(calls) : overrides.provider;
  const prepare = vi.fn(
    overrides.prepareSourceLink ??
      (async (candidate: SelectionSnapshot): Promise<SourceLinkResult> => ({
        ok: true,
        value: makePreparedLink(candidate),
      })),
  );
  const save = vi.fn(
    overrides.saveVocabulary ??
      (async (input: VocabularySaveInput): Promise<VocabularySaveResult> => savedResult(input)),
  );
  const settings = { defaultLanguage: "zh-CN", autoSave: overrides.autoSave ?? false };
  const deps: QueryControllerDependencies = {
    getProvider: () => {
      if (overrides.providerResolution) {
        return overrides.providerResolution;
      }
      if (!provider) {
        return aiFailure("MISSING_API_KEY");
      }
      return { ok: true, value: provider };
    },
    getSettings: () => ({ ...settings }),
    prepareSourceLink: prepare,
    saveVocabulary: save,
    now: () => new Date("2026-12-17T22:50:00.000Z"),
  };
  const controller = new QueryController(deps);
  return { controller, snapshot, calls, provider, prepare, save, settings };
}

describe("query controller loading and result validation", () => {
  it("moves idle -> loading -> structured success and passes only selection context", async () => {
    const pending = deferred<WordAnalysisResult>();
    const providerCalls: WordLookupContext[] = [];
    const harness = makeHarness({
      provider: immediateProvider(providerCalls, () => pending.promise),
    });
    const running = harness.controller.start(harness.snapshot);
    expect(harness.controller.state.status).toBe("loading");
    expect(harness.controller.state.snapshot).toEqual(harness.snapshot);
    expect(providerCalls[0]).toEqual({
      word: "ubiquitous",
      language: "zh-CN",
      heading: "Context",
      paragraph: "The ubiquitous tool is useful.",
      currentSentence: "The ubiquitous tool is useful.",
      previousSentence: null,
      nextSentence: null,
    });
    expect(JSON.stringify(providerCalls[0])).not.toContain("articles/demo.md");
    expect(harness.prepare).not.toHaveBeenCalled();
    expect(harness.save).not.toHaveBeenCalled();

    pending.resolve({ ok: true, value: analysisFor("ubiquitous") });
    await running;
    expect(harness.controller.state).toMatchObject({
      status: "success",
      queriedAt: "2026-12-17T22:50:00.000Z",
      saveStatus: "idle",
      saveMessage: null,
    });
    expect(harness.controller.state.analysis?.isMock).toBe(true);
    expect(harness.controller.state.analysis?.explanation.chineseMeaning).toBe(
      "含义-ubiquitous",
    );
  });

  it("shows selection errors without calling a provider", async () => {
    const calls: WordLookupContext[] = [];
    const harness = makeHarness({ provider: immediateProvider(calls) });
    harness.controller.showCaptureError({
      code: "PHRASE_OR_SENTENCE",
      message: "当前只支持单个英文单词。",
    });
    expect(harness.controller.state).toMatchObject({
      status: "error",
      error: { code: "PHRASE_OR_SENTENCE", message: "当前只支持单个英文单词。" },
    });
    expect(calls).toHaveLength(0);
    expect(harness.prepare).not.toHaveBeenCalled();
    expect(harness.save).not.toHaveBeenCalled();
    await harness.controller.save();
    expect(harness.save).not.toHaveBeenCalled();
  });

  it("surfaces missing-key and provider errors as clear error states", async () => {
    const missing = makeHarness({ provider: null });
    await missing.controller.start(missing.snapshot);
    expect(missing.controller.state).toMatchObject({
      status: "error",
      error: { code: "MISSING_API_KEY" },
    });

    const failed = makeHarness({
      provider: immediateProvider([], async () =>
        aiFailure("RATE_LIMITED"),
      ),
    });
    await failed.controller.start(failed.snapshot);
    expect(failed.controller.state).toMatchObject({
      status: "error",
      error: { code: "RATE_LIMITED" },
    });
    expect(failed.save).not.toHaveBeenCalled();
  });

  it("rejects malformed provider output or a mismatched English word before Save", async () => {
    const malformed = makeHarness({
      provider: immediateProvider([], async (input) => ({
        ok: true,
        value: {
          ...analysisFor(input.word),
          explanation: {
            ...analysisFor(input.word).explanation,
            chineseMeaning: "",
          },
        },
      })),
    });
    await malformed.controller.start(malformed.snapshot);
    expect(malformed.controller.state).toMatchObject({
      status: "error",
      error: { code: "INVALID_RESULT" },
    });

    const mismatch = makeHarness({
      provider: immediateProvider([], async () => ({
        ok: true,
        value: analysisFor("resilient"),
      })),
    });
    await mismatch.controller.start(mismatch.snapshot);
    expect(mismatch.controller.state).toMatchObject({
      status: "error",
      error: { code: "WORD_MISMATCH" },
    });
    await mismatch.controller.save();
    expect(mismatch.save).not.toHaveBeenCalled();
  });

  it("turns a thrown provider error into BAD_RESPONSE", async () => {
    const harness = makeHarness({
      provider: immediateProvider([], async () => {
        throw new Error("provider crashed");
      }),
    });
    await harness.controller.start(harness.snapshot);
    expect(harness.controller.state.status).toBe("error");
    expect(harness.controller.state.error?.code).toBe("BAD_RESPONSE");
  });
});

describe("query cancellation and stale responses", () => {
  it("Cancel while loading discards the late result and never saves", async () => {
    const pending = deferred<WordAnalysisResult>();
    const harness = makeHarness({
      provider: immediateProvider([], () => pending.promise),
    });
    const running = harness.controller.start(harness.snapshot);
    harness.controller.cancel();
    expect(harness.controller.state).toMatchObject({
      status: "idle",
      snapshot: null,
      saveMessage: "已取消，本次内容不会保存。",
    });
    pending.resolve({ ok: true, value: analysisFor("ubiquitous") });
    await running;
    expect(harness.controller.state.status).toBe("idle");
    expect(harness.controller.state.analysis).toBeNull();
    expect(harness.save).not.toHaveBeenCalled();
    expect(harness.prepare).not.toHaveBeenCalled();
  });

  it("Cancel after a successful result discards it and blocks Save", async () => {
    const harness = makeHarness();
    await harness.controller.start(harness.snapshot);
    expect(harness.controller.state.status).toBe("success");
    harness.controller.cancel();
    expect(harness.controller.state.status).toBe("idle");
    await harness.controller.save();
    expect(harness.save).not.toHaveBeenCalled();
    expect(harness.prepare).not.toHaveBeenCalled();
  });

  it("keeps Cancel available during loading but treats closing/reset as discard", async () => {
    const pending = deferred<WordAnalysisResult>();
    const harness = makeHarness({
      provider: immediateProvider([], () => pending.promise),
    });
    const running = harness.controller.start(harness.snapshot);
    harness.controller.reset();
    expect(harness.controller.state.status).toBe("idle");
    expect(harness.controller.state.saveMessage).toBeNull();
    pending.resolve({ ok: true, value: analysisFor("ubiquitous") });
    await running;
    expect(harness.controller.state.status).toBe("idle");
    expect(harness.save).not.toHaveBeenCalled();
  });

  it("a slow older response cannot overwrite a newer query result", async () => {
    const pendingByWord = new Map<string, ReturnType<typeof deferred<WordAnalysisResult>>>();
    const calls: WordLookupContext[] = [];
    const provider = immediateProvider(calls, (input) => {
      const pending = deferred<WordAnalysisResult>();
      pendingByWord.set(input.word, pending);
      return pending.promise;
    });
    const harness = makeHarness({ provider });
    const first = makeSnapshot({ word: "ubiquitous" });
    const second = makeSnapshot({ word: "resilient", path: "articles/other.md" });
    const firstRun = harness.controller.start(first);
    const secondRun = harness.controller.start(second);
    expect(harness.controller.state.snapshot).toEqual(second);
    pendingByWord.get("resilient")?.resolve({
      ok: true,
      value: analysisFor("resilient"),
    });
    await secondRun;
    const afterSecond = harness.controller.state;
    expect(afterSecond.analysis?.explanation.english).toBe("resilient");
    expect(afterSecond.snapshot).toEqual(second);

    pendingByWord.get("ubiquitous")?.resolve({
      ok: true,
      value: analysisFor("ubiquitous"),
    });
    await firstRun;
    expect(harness.controller.state).toBe(afterSecond);
    expect(harness.controller.state.analysis?.explanation.english).toBe("resilient");
    expect(harness.save).not.toHaveBeenCalled();
  });

  it("a cancelled slow request is not auto-saved even when Auto Save is enabled", async () => {
    const pending = deferred<WordAnalysisResult>();
    const harness = makeHarness({
      autoSave: true,
      provider: immediateProvider([], () => pending.promise),
    });
    const running = harness.controller.start(harness.snapshot);
    harness.controller.cancel();
    pending.resolve({ ok: true, value: analysisFor("ubiquitous") });
    await running;
    expect(harness.save).not.toHaveBeenCalled();
  });
});

describe("query Save behavior", () => {
  it("Save sends the verified result/source link once and cannot be clicked twice in flight", async () => {
    const link = deferred<SourceLinkResult>();
    const harness = makeHarness({
      prepareSourceLink: () => link.promise,
    });
    await harness.controller.start(harness.snapshot);
    const firstSave = harness.controller.save();
    expect(harness.controller.state.saveStatus).toBe("saving");
    const secondSave = harness.controller.save();
    await Promise.resolve();
    expect(harness.prepare).toHaveBeenCalledTimes(1);
    expect(harness.save).not.toHaveBeenCalled();

    link.resolve({ ok: true, value: makePreparedLink(harness.snapshot) });
    await Promise.all([firstSave, secondSave]);
    expect(harness.prepare).toHaveBeenCalledTimes(1);
    expect(harness.save).toHaveBeenCalledTimes(1);
    const input = harness.save.mock.calls[0]?.[0];
    expect(input).toMatchObject({
      queriedAt: "2026-12-17T22:50:00.000Z",
      language: "zh-CN",
      provider: "mock",
      model: "local-mock",
    });
    expect(input?.explanation.chineseMeaning).toBe("含义-ubiquitous");
    expect(input?.explanation).toEqual(
      harness.controller.state.analysis?.explanation,
    );
    expect(Object.keys(input?.explanation ?? {}).sort()).toEqual([
      "chineseMeaning",
      "english",
      "englishMeaning",
      "example",
      "exampleTranslation",
      "partOfSpeech",
    ]);
    expect(input?.sourceLink).toEqual(makePreparedLink(harness.snapshot));
    expect(harness.controller.state).toMatchObject({
      saveStatus: "saved",
      saveWarning: null,
    });
    expect(harness.controller.state.saveMessage).toContain("第 1 条");

    await harness.controller.save();
    expect(harness.save).toHaveBeenCalledTimes(1);
  });

  it("requires an explicit successful result before Save can do anything", async () => {
    const harness = makeHarness();
    await harness.controller.save();
    expect(harness.prepare).not.toHaveBeenCalled();
    const pending = deferred<WordAnalysisResult>();
    const slow = makeHarness({
      provider: immediateProvider([], () => pending.promise),
    });
    const running = slow.controller.start(slow.snapshot);
    await slow.controller.save();
    expect(slow.prepare).not.toHaveBeenCalled();
    pending.resolve({ ok: true, value: analysisFor("ubiquitous") });
    await running;
    expect(slow.controller.state.status).toBe("success");
  });

  it("does not prepare a source link or save when Auto Save is off", async () => {
    const harness = makeHarness();
    await harness.controller.start(harness.snapshot);
    expect(harness.controller.state.status).toBe("success");
    expect(harness.prepare).not.toHaveBeenCalled();
    expect(harness.save).not.toHaveBeenCalled();
  });

  it("auto-saves exactly once after success only when Auto Save was enabled", async () => {
    const harness = makeHarness({ autoSave: true });
    await harness.controller.start(harness.snapshot);
    expect(harness.prepare).toHaveBeenCalledTimes(1);
    expect(harness.save).toHaveBeenCalledTimes(1);
    expect(harness.controller.state.saveStatus).toBe("saved");
  });

  it("shows a source-link error and allows a retry without saving prematurely", async () => {
    const prepare = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        error: { code: "PARAGRAPH_CHANGED", message: "原段落已改变。" },
      } satisfies SourceLinkResult)
      .mockResolvedValueOnce({
        ok: true,
        value: makePreparedLink(makeSnapshot()),
      } satisfies SourceLinkResult);
    const harness = makeHarness({ prepareSourceLink: prepare });
    await harness.controller.start(harness.snapshot);
    await harness.controller.save();
    expect(harness.controller.state).toMatchObject({
      saveStatus: "error",
      saveMessage: "原段落已改变。",
    });
    expect(harness.save).not.toHaveBeenCalled();

    await harness.controller.save();
    expect(prepare).toHaveBeenCalledTimes(2);
    expect(harness.save).toHaveBeenCalledTimes(1);
    expect(harness.controller.state.saveStatus).toBe("saved");
  });

  it("reports save errors, duplicate results, and warnings without presenting them as a new save", async () => {
    const failed = makeHarness({
      saveVocabulary: async () => ({
        ok: false,
        error: { code: "VOCABULARY_WRITE_FAILED", message: "写入失败。" },
      }),
    });
    await failed.controller.start(failed.snapshot);
    await failed.controller.save();
    expect(failed.controller.state.saveStatus).toBe("error");
    expect(failed.controller.state.saveMessage).toBe("写入失败。");

    const duplicate = makeHarness({
      saveVocabulary: async () => ({
        ok: true,
        value: {
          status: "duplicate",
          existingRecordId: "wordharvest-existing",
          vocabularyPath: "WordHarvest/Vocabulary.md",
          dedupeKey: "key",
          message: "duplicate",
        },
      }),
    });
    await duplicate.controller.start(duplicate.snapshot);
    await duplicate.controller.save();
    expect(duplicate.controller.state.saveStatus).toBe("duplicate");
    expect(duplicate.controller.state.saveMessage).toContain("已经保存过");

    const warning = makeHarness({
      prepareSourceLink: async (candidate) => ({
        ok: true,
        value: {
          ...makePreparedLink(candidate),
          resolution: "file-fallback",
          exact: false,
          blockId: null,
          subpath: "",
          link: "[[demo|ubiquitous]]",
          warning: "无法精确定位。",
        },
      }),
      saveVocabulary: async (input) => {
        const base = savedResult(input);
        if (base.ok && base.value.status === "saved") {
          return {
            ok: true,
            value: {
              ...base.value,
              exact: false,
              warning: "该生词使用非精确降级链接。",
            },
          };
        }
        return base;
      },
    });
    await warning.controller.start(warning.snapshot);
    await warning.controller.save();
    expect(warning.controller.state.saveStatus).toBe("saved");
    expect(warning.controller.state.saveWarning).toBe("该生词使用非精确降级链接。");
  });
});
