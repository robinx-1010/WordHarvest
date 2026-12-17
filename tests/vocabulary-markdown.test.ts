import { describe, expect, it } from "vitest";
import {
  buildVocabularyRecordDraft,
  computeVocabularyDedupeKey,
  escapeMarkdownInline,
  parseVocabularyMarkdown,
  planVocabularyAppend,
  renderVocabularyEntry,
  type VocabularyAppendPlan,
} from "../src/vocabulary/markdown";
import {
  makeFallbackLink,
  makePreparedLink,
  makeSaveInput,
  makeSnapshot,
  sequentialRecordIds,
} from "./helpers/vocabulary-fixtures";

const fixedNow = () => new Date("2026-12-17T22:50:00.000Z");

function buildDraft(input = makeSaveInput({ queriedAt: "2026-12-17T22:50:00+08:00" })) {
  const result = buildVocabularyRecordDraft(input, {
    createRecordId: () => "wordharvest-0000000000000001",
    now: fixedNow,
  });
  if (!result.ok) {
    throw new Error(result.error.message);
  }
  return result.value;
}

function expectAppend(plan: VocabularyAppendPlan) {
  if (plan.kind !== "append") {
    throw new Error(`Expected append, received ${plan.kind}`);
  }
  return plan;
}

describe("vocabulary record construction", () => {
  it("builds deterministic hidden metadata and stores source/query details", () => {
    const draft = buildDraft(
      makeSaveInput({
        queriedAt: "2026-12-17T22:50:00+08:00",
        language: "zh-CN",
        provider: "mock",
        model: "mock-word-model",
        explanation: { chineseMeaning: "  无处不在的；普遍存在的  " },
      }),
    );

    expect(draft.explanation.chineseMeaning).toBe("无处不在的；普遍存在的");
    expect(draft.record).toMatchObject({
      schemaVersion: 1,
      recordId: "wordharvest-0000000000000001",
      word: "ubiquitous",
      normalizedWord: "ubiquitous",
      sourcePath: "articles/demo.md",
      sourceName: "demo.md",
      sourceHeading: "Context",
      queriedAt: "2026-12-17T14:50:00.000Z",
      language: "zh-CN",
      provider: "mock",
      model: "mock-word-model",
      anchor: {
        link: "[[demo#^vocab-aaaaaaaa|ubiquitous]]",
        subpath: "#^vocab-aaaaaaaa",
        blockId: "vocab-aaaaaaaa",
        resolution: "added-block",
        exact: true,
        locator: "block:vocab-aaaaaaaa",
      },
    });
    expect(draft.record.sourceContext).toEqual({
      paragraph: "The ubiquitous tool is useful.",
      previousSentence: null,
      currentSentence: "The ubiquitous tool is useful.",
      nextSentence: null,
    });
  });

  it("rejects blank explanation fields before any filesystem work", () => {
    const base = makeSaveInput();
    for (const field of [
      "english",
      "partOfSpeech",
      "chineseMeaning",
      "contextualMeaning",
      "explanation",
      "example",
      "exampleTranslation",
    ] as const) {
      const result = buildVocabularyRecordDraft(
        {
          ...base,
          explanation: { ...base.explanation, [field]: "   " },
        },
        { createRecordId: sequentialRecordIds(), now: fixedNow },
      );
      expect(!result.ok && result.error.code).toBe("INVALID_INPUT");
    }
  });

  it("rejects an AI English field that does not match the selected word", () => {
    const result = buildVocabularyRecordDraft(
      makeSaveInput({ explanation: { english: "resilient" } }),
      { createRecordId: sequentialRecordIds(), now: fixedNow },
    );
    expect(!result.ok && result.error.code).toBe("WORD_MISMATCH");
  });

  it("accepts case/punctuation variants of the same English word", () => {
    const snapshot = makeSnapshot({ word: "Ubiquitous" });
    const input = makeSaveInput({
      snapshot,
      explanation: { english: "ubiquitous" },
    });
    const result = buildVocabularyRecordDraft(input, {
      createRecordId: sequentialRecordIds(),
      now: fixedNow,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.record.word).toBe("Ubiquitous");
      expect(result.value.record.normalizedWord).toBe("ubiquitous");
    }
  });

  it("rejects inconsistent source links and invalid timestamps", () => {
    const input = makeSaveInput({ queriedAt: "not-a-date" });
    const badTime = buildVocabularyRecordDraft(input, {
      createRecordId: sequentialRecordIds(),
      now: fixedNow,
    });
    expect(!badTime.ok && badTime.error.code).toBe("INVALID_INPUT");

    const snapshot = makeSnapshot();
    const goodLink = makePreparedLink(snapshot);
    const candidates = [
      { ...goodLink, targetPath: "other.md" },
      { ...goodLink, alias: "other" },
      { ...goodLink, exact: false },
      { ...goodLink, blockId: null },
      { ...goodLink, resolution: "file-fallback" as const },
    ];
    for (const sourceLink of candidates) {
      const result = buildVocabularyRecordDraft(
        { ...makeSaveInput({ snapshot }), sourceLink },
        { createRecordId: sequentialRecordIds(), now: fixedNow },
      );
      expect(!result.ok && result.error.code).toBe("INVALID_SOURCE_LINK");
    }
  });

  it("accepts explicitly non-exact heading/file fallback links", () => {
    for (const resolution of ["heading-fallback", "file-fallback"] as const) {
      const snapshot = makeSnapshot();
      const sourceLink = makeFallbackLink(snapshot, resolution);
      const result = buildVocabularyRecordDraft(
        makeSaveInput({ snapshot, sourceLink }),
        { createRecordId: sequentialRecordIds(), now: fixedNow },
      );
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.record.anchor.exact).toBe(false);
        expect(result.value.record.anchor.locator).toContain("fallback:");
      }
    }
  });
});

describe("stable vocabulary dedupe keys", () => {
  const makeRecord = (
    word = "ubiquitous",
    path = "articles/demo.md",
    block = "vocab-aaaaaaaa",
    offset = 20,
  ) => {
    const snapshot = makeSnapshot({ word, path, paragraphOffset: offset });
    const draft = buildDraft(
      makeSaveInput({ snapshot, sourceLink: makePreparedLink(snapshot, block) }),
    );
    return draft.record;
  };

  it("uses normalized word + source path + stable block locator", () => {
    expect(computeVocabularyDedupeKey(makeRecord())).toBe(
      computeVocabularyDedupeKey(makeRecord()),
    );
    expect(computeVocabularyDedupeKey(makeRecord("Ubiquitous"))).toBe(
      computeVocabularyDedupeKey(makeRecord("ubiquitous")),
    );
    expect(computeVocabularyDedupeKey(makeRecord("ubiquitous", "articles/other.md"))).not.toBe(
      computeVocabularyDedupeKey(makeRecord()),
    );
    expect(computeVocabularyDedupeKey(makeRecord("ubiquitous", "articles/demo.md", "vocab-bbbbbbbb"))).not.toBe(
      computeVocabularyDedupeKey(makeRecord()),
    );
  });

  it("does not depend on paragraph offset when the precise block ID is the same", () => {
    expect(computeVocabularyDedupeKey(makeRecord("ubiquitous", "articles/demo.md", "vocab-aaaaaaaa", 20))).toBe(
      computeVocabularyDedupeKey(makeRecord("ubiquitous", "articles/demo.md", "vocab-aaaaaaaa", 500)),
    );
  });

  it("marks fallback locators as best effort and distinguishes their captured positions", () => {
    const firstSnapshot = makeSnapshot({ paragraphOffset: 20 });
    const secondSnapshot = makeSnapshot({ paragraphOffset: 200 });
    const first = buildDraft(
      makeSaveInput({
        snapshot: firstSnapshot,
        sourceLink: makeFallbackLink(firstSnapshot, "heading-fallback"),
      }),
    );
    const same = buildDraft(
      makeSaveInput({
        snapshot: firstSnapshot,
        sourceLink: makeFallbackLink(firstSnapshot, "heading-fallback"),
      }),
    );
    const other = buildDraft(
      makeSaveInput({
        snapshot: secondSnapshot,
        sourceLink: makeFallbackLink(secondSnapshot, "heading-fallback"),
      }),
    );
    expect(first.record.anchor.exact).toBe(false);
    expect(computeVocabularyDedupeKey(first.record)).toBe(
      computeVocabularyDedupeKey(same.record),
    );
    expect(computeVocabularyDedupeKey(first.record)).not.toBe(
      computeVocabularyDedupeKey(other.record),
    );
  });
});

describe("Markdown rendering and safe metadata", () => {
  it("escapes Markdown/HTML formatting and keeps metadata out of harm's way", () => {
    const tricky =
      "  *stars* [link](x) <b>bold</b> & pipe | _under_ ~strike~ $math$ #tag `code` \\slash\nsecond line  ";
    const escaped = escapeMarkdownInline(tricky);
    expect(escaped).not.toContain("<b>");
    expect(escaped).not.toContain("\n");
    expect(escaped).toContain("&lt;b&gt;bold&lt;/b&gt;");
    expect(escaped).toContain("\\*stars\\*");
    expect(escaped).toContain("\\[link\\](x)");
    expect(escaped).toContain("\\|");
    expect(escaped).toContain("\\\\slash");
    expect(escaped).toContain("second line");

    const draft = buildDraft(
      makeSaveInput({
        explanation: {
          chineseMeaning: tricky,
          explanation: "contains --> comment terminator and <script>alert(1)</script>",
        },
      }),
    );
    const entry = renderVocabularyEntry(draft.record, draft.explanation, 1);
    expect(entry.startsWith("<!-- wordharvest-record:v1:")).toBe(true);
    expect(entry.endsWith("<!-- /wordharvest-record -->")).toBe(true);
    expect(entry).not.toContain("<script>");
    expect(entry).toContain("&lt;script&gt;");
    expect(parseVocabularyMarkdown(entry).issues).toEqual([]);
  });

  it("round-trips hidden metadata regardless of special characters in visible text", () => {
    const draft = buildDraft(
      makeSaveInput({
        explanation: {
          chineseMeaning: "含 --> 与 ** 和 ]]> 的释义",
          contextualMeaning: "第一行\n第二行",
        },
      }),
    );
    const entry = renderVocabularyEntry(draft.record, draft.explanation, 1);
    expect(entry).toContain("#### 1. [[demo#^vocab-aaaaaaaa|ubiquitous]]");
    expect(entry).toContain("- 中文（Chinese Meaning）：");
    expect(entry).toContain("- 原文来源：[[demo#^vocab-aaaaaaaa|ubiquitous]]");
    expect(entry).toContain("- 查询时间：2026-12-17T22:50:00.000Z");
    expect(entry).not.toContain("- 定位提示：");

    const parsed = parseVocabularyMarkdown(entry);
    expect(parsed.issues).toEqual([]);
    expect(parsed.records).toHaveLength(1);
    expect(parsed.records[0]?.record).toEqual(draft.record);
    expect(parsed.records[0]?.raw).toBe(entry);
  });

  it("uses comment-safe metadata tokens and still reads legacy URL-safe tokens", () => {
    const draft = buildDraft();
    const entry = renderVocabularyEntry(draft.record, draft.explanation, 1);
    const token = /^<!-- wordharvest-record:v1:([^ ]+) -->/u.exec(entry)?.[1];
    expect(token).toBeTruthy();
    expect(token).not.toContain("-");
    expect(token).not.toContain("_");

    const legacyToken = Buffer.from(
      JSON.stringify(draft.record),
      "utf8",
    ).toString("base64url");
    const legacyEntry = entry.replace(token ?? "", legacyToken);
    const parsed = parseVocabularyMarkdown(legacyEntry);
    expect(parsed.issues).toEqual([]);
    expect(parsed.records[0]?.record).toEqual(draft.record);
  });

  it("adds an explicit visible warning for a non-exact fallback link", () => {
    const snapshot = makeSnapshot();
    const draft = buildDraft(
      makeSaveInput({
        snapshot,
        sourceLink: makeFallbackLink(snapshot, "heading-fallback"),
      }),
    );
    const entry = renderVocabularyEntry(draft.record, draft.explanation, 1);
    expect(entry).toContain("- 定位提示：此来源链接为非精确降级链接");
  });
});

describe("append planning and deduplication", () => {
  it("builds a new file with a header and first clickable record", () => {
    const plan = expectAppend(planVocabularyAppend("", buildDraft()));
    expect(plan.entryNumber).toBe(1);
    expect(plan.content.startsWith("# WordHarvest\n\n")).toBe(true);
    expect(plan.content).toContain("#### 1. [[demo#^vocab-aaaaaaaa|ubiquitous]]");
    const parsed = parseVocabularyMarkdown(plan.content);
    expect(parsed.issues).toEqual([]);
    expect(parsed.records).toHaveLength(1);
  });

  it("preserves arbitrary existing Markdown byte-for-byte while appending", () => {
    const existing = "# My own notes\n\nKeep **this exactly**.";
    const plan = expectAppend(planVocabularyAppend(existing, buildDraft()));
    expect(plan.content.startsWith(existing)).toBe(true);
    expect(plan.content.slice(existing.length)).toMatch(/^\n\n<!-- wordharvest-record:v1:/u);
    expect(plan.content).not.toContain("# WordHarvest\n");
    expect(plan.entryNumber).toBe(1);
    expect(parseVocabularyMarkdown(plan.content).records).toHaveLength(1);

    const existingWithBlankLine = `${existing}\n\n`;
    const secondPlan = expectAppend(
      planVocabularyAppend(existingWithBlankLine, buildDraft()),
    );
    expect(secondPlan.content.startsWith(existingWithBlankLine)).toBe(true);
    expect(secondPlan.content.slice(existingWithBlankLine.length)).toMatch(
      /^<!-- wordharvest-record:v1:/u,
    );
  });

  it("blocks the same word/source/block and allows a different block or article", () => {
    const ids = sequentialRecordIds();
    const firstDraft = buildVocabularyRecordDraft(
      makeSaveInput({ queriedAt: "2026-12-17T22:50:00+08:00" }),
      { createRecordId: ids, now: fixedNow },
    );
    if (!firstDraft.ok) {
      throw new Error(firstDraft.error.message);
    }
    const firstPlan = expectAppend(planVocabularyAppend("", firstDraft.value));

    const duplicateDraft = buildVocabularyRecordDraft(
      makeSaveInput({ queriedAt: "2026-12-17T22:51:00+08:00" }),
      { createRecordId: ids, now: fixedNow },
    );
    if (!duplicateDraft.ok) {
      throw new Error(duplicateDraft.error.message);
    }
    const duplicate = planVocabularyAppend(firstPlan.content, duplicateDraft.value);
    expect(duplicate.kind).toBe("duplicate");
    if (duplicate.kind === "duplicate") {
      expect(duplicate.existingRecordId).toBe("wordharvest-0000000000000001");
      expect(duplicate.existingRecords).toBe(1);
    }

    const sameWordOtherBlockSnapshot = makeSnapshot();
    const otherBlockDraft = buildDraft(
      makeSaveInput({
        snapshot: sameWordOtherBlockSnapshot,
        sourceLink: makePreparedLink(sameWordOtherBlockSnapshot, "vocab-bbbbbbbb"),
      }),
    );
    const secondPlan = expectAppend(
      planVocabularyAppend(firstPlan.content, otherBlockDraft),
    );
    expect(secondPlan.entryNumber).toBe(2);
    expect(secondPlan.content.startsWith(firstPlan.content)).toBe(true);
    expect(parseVocabularyMarkdown(secondPlan.content).records).toHaveLength(2);

    const otherArticleSnapshot = makeSnapshot({ path: "articles/other.md" });
    const otherArticleDraft = buildDraft(
      makeSaveInput({
        snapshot: otherArticleSnapshot,
        sourceLink: makePreparedLink(otherArticleSnapshot),
      }),
    );
    const thirdPlan = expectAppend(
      planVocabularyAppend(secondPlan.content, otherArticleDraft),
    );
    expect(thirdPlan.entryNumber).toBe(3);
    expect(parseVocabularyMarkdown(thirdPlan.content).records).toHaveLength(3);
  });

  it("treats case variants of the same word and block as duplicates", () => {
    const first = expectAppend(planVocabularyAppend("", buildDraft()));
    const capitalizedSnapshot = makeSnapshot({ word: "Ubiquitous" });
    const capitalized = buildDraft(
      makeSaveInput({
        snapshot: capitalizedSnapshot,
        sourceLink: makePreparedLink(capitalizedSnapshot),
        explanation: { english: "ubiquitous" },
      }),
    );
    const result = planVocabularyAppend(first.content, capitalized);
    expect(result.kind).toBe("duplicate");
  });

  it("blocks duplicate fallback records at the same captured paragraph position", () => {
    const snapshot = makeSnapshot();
    const fallback = makeFallbackLink(snapshot, "file-fallback");
    const first = expectAppend(
      planVocabularyAppend(
        "",
        buildDraft(makeSaveInput({ snapshot, sourceLink: fallback })),
      ),
    );
    const again = planVocabularyAppend(
      first.content,
      buildDraft(makeSaveInput({ snapshot, sourceLink: fallback })),
    );
    expect(again.kind).toBe("duplicate");
  });

  it("refuses to modify malformed plugin metadata or unmatched markers", () => {
    const draft = buildDraft();
    const malformed = [
      "<!-- wordharvest-record:v1:not-valid-json -->\n#### broken\n<!-- /wordharvest-record -->",
      "User text\n<!-- wordharvest-record:v1:abc -->\nno closing marker",
      "<!-- wordharvest-record:v1:eyJzY2hlbWFWZXJzaW9uIjoxfQ -->\n#### bad shape\n<!-- /wordharvest-record -->",
    ];
    for (const content of malformed) {
      const parsed = parseVocabularyMarkdown(content);
      expect(parsed.issues.length).toBeGreaterThan(0);
      const plan = planVocabularyAppend(content, draft);
      expect(plan.kind).toBe("error");
      if (plan.kind === "error") {
        expect(plan.error.code).toBe("CORRUPT_VOCABULARY_METADATA");
      }
    }
  });
});
