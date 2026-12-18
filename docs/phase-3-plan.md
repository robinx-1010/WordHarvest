# WordHarvest Phase 3 implementation plan

Status: **deferred — retained for later, not started**. The user kept this plan
while skipping Phase 3 through Phase 4 and the V1.0.0 freeze. It is now an input
to [the V2 roadmap](v2-roadmap.md), not an approved V2 implementation order. No
implementation code has been changed for this plan.

## Baseline and confirmed scope

Phase 2 is complete in commit `13abe73` (WordHarvest, Plugin ID `wordharvest`).
The approved Phase 3 scope from the Phase 1 plan is:

1. Phrase and complete-sentence templates.
2. Editing an explanation result.
3. A standalone vocabulary manager with search, edit, delete and source context.
4. Reading-mode native selection mapping.
5. Stronger source anchors and recovery when an anchor becomes invalid.
6. Completing only the settings needed by these behaviors.

Phase 3 will be developed with local mock data only. Real API verification,
release packaging and formal installation are Phase 4. No new AI provider,
retry/backoff, streaming, prompt-customization, mobile, DSH integration or
unrelated settings are added in Phase 3. Existing word behavior and the compact
five-item saved layout remain the regression baseline.

## Working rules

- Implement one numbered step at a time; run that step's tests before proceeding.
- Explain any failed test and its impact before changing code.
- Never rewrite or delete old `v1`/`v2` vocabulary entries silently.
- Keep all tests and exploratory work in the project test Vault only.
- Do not call a real AI API or request a real key in Phase 3.
- Do not start the next step automatically after Phase 3; Phase 4 needs separate
  approval.

## Step 0 — Freeze template formats and data-format decisions

**Goal:** decide the contracts before changing the selection, prompt, UI or save
code. This step produces a short decision record (and tests only after approval).

Tasks:

- Define recognition rules for the three templates: English word, English
  phrase and complete English sentence. Include whitespace/punctuation,
  contractions, hyphenated words, multi-line selections, quoted text and
  ambiguous punctuation. Reject unsupported or uncertain text explicitly; never
  silently turn a sentence into a word.
- Propose the exact visible fields and order for phrase and sentence templates.
  The word template stays exactly the current six AI values / five visible items.
  Each template must use the same field order in the query panel and saved
  Markdown; do not add old context/source/Provider fields back.
- Choose the next metadata version for any new template kind or recovery
  locator. Preserve read/dedupe support for `v1` and `v2`; do not rewrite them.
  Decide how the manager treats legacy `v1` entries (read-only versus explicit
  conversion); no automatic conversion is allowed without approval.
- Confirm the minimum necessary settings for the approved Phase 3 behaviors.
  Anything not needed by those behaviors is out of scope.

Gate: user approves the template field list, compatibility behavior and settings
before code for the remaining steps begins.

## Step 1 — Generalize selection capture for three templates

**Goal:** capture an English word, phrase or complete sentence with an exact
source range without changing existing word behavior.

Tasks:

- Introduce a discriminated template/snapshot type (`word`, `phrase`, `sentence`)
  and range-aware pure validators. Keep the current word validator/capture as
  the compatibility path for existing word results.
- Build phrase/sentence recognition from the approved Step 0 rules, including
  forward/backward selections, punctuation, whitespace normalization and source
  range validation (the selection must still equal the source slice).
- Reuse existing heading/paragraph/sentence extraction with the selected range
  instead of assuming a single-word range.
- Define explicit issue messages for empty, unsupported, multiple selections and
  ambiguous template classification.

Likely files: `src/selection/types.ts`, `src/selection/capture.ts`, word/template
validation modules, selection tests and fixtures.

Acceptance: old word cwd tests stay unchanged and green; each new template has
positive/negative unit cases; source/current selection mismatch is rejected.

## Step 2 — Template-specific AI contracts, prompts, validation and Mock data

**Goal:** send and validate the right contract for each template while keeping
the existing word result exactly compatible.

Tasks:

- Define separate runtime-validated result types per approved template. Do not
  reuse or widen the word shape implicitly.
- Add prompt builders that request only the approved fields; provide only the
  selected text and necessary context. Treat context as data, not instructions.
- Add matching Mock provider/local HTTP mock responses for phrase and sentence,
  with a clear mock marker in test values and no real network call.
- Reject missing/extra/empty fields, wrong types, truncated responses, wrong
  selected text and unknown template kinds before Save.

Likely files: `src/ai/types.ts`, `src/ai/protocol.ts`, `src/ai/mock-provider.ts`,
`tests/mock-openai-server.mjs`, protocol/provider tests.

Acceptance: word contract still passes existing tests; phrase/sentence valid
responses pass; malformed or stale-template responses never enable Save.

## Step 3 — Save phrase/sentence entries safely with backward compatibility

**Goal:** persist the new templates only after template-specific validation,
without breaking old entries or the five-item word layout.

Tasks:

- Generalize the saved-record envelope to identify the template and preserve the
  approved display structure. Word records remain the existing six-value shape;
  the link title uses the selected phrase/sentence in place of a single word.
- Keep existing word dedupe key semantics unchanged. Define and test an
  equivalent normalized-text + source-path + locator key for phrase/sentence;
  same text in a different article/paragraph remains distinct.
- Keep the existing Block ID consent rules, exact heading link and file/heading
  fallback rules. Do not add a new source-edit mechanism.
- Extend parser/renderer with the approved next metadata version while retaining
  `v1`/`v2` read/dedupe. Existing bytes must remain a strict prefix on append.
- Keep `Vault.process`/serial queue behavior and corrupt-metadata refusal.

Likely files: `src/vocabulary/types.ts`, `presentation.ts`, `markdown.ts`,
`repository.ts`, `src/anchors/*` only where alias/range generalization is
required, fixture and repository/markdown tests.

Acceptance: old word tests, v1/v2 compatibility and escaping/atomicity tests all
stay green; new template saves dedupe and link to the correct source paragraph.

## Step 4 — Edit before Save in the query panel

**Goal:** let the user correct explanation text before deciding to Save.

Tasks:

- Add an Edit control only when a successful validated result exists. It opens
  editable fields for the approved template while the selected word/phrase/
  sentence title and source anchor stay fixed (changing the title must not
  silently change dedupe/link identity).
- Use the same field validators as Save; empty/invalid edits cannot be saved.
  Keep the original validated result for the Edit session, discard edits on
  Cancel, and do not let a late response overwrite the user's draft.
- Save the edited, revalidated values through the existing queue and source-link
  flow. Repeating Save still cannot create duplicates; no-result Save stays
  disabled.
- Do not add a second editor, preview screen or editing history in this step.

Likely files: `src/query/query-controller.ts`, `src/ui/query-view.ts`,
`styles.css`, query controller tests and a real runtime check.

Acceptance: unedited word behavior is unchanged; edits are validated; Cancel
leaves no files changed; Save stores exactly what the panel shows.

## Step 5 — Standalone vocabulary manager: read, search and context

**Goal:** create an independent view of the configured vocabulary file without
changing entries yet.

Tasks:

- Add a "WordHarvest Vocabulary" view/command opened through public Obsidian
  APIs; read the configured vocabulary Markdown and list records from `v1`/`v2`
  and the approved new version.
- Display each entry's approved fields and provide search over English, Chinese
  and the approved meaning fields. Show source context by resolving the stored
  anchor or reading the source paragraph; if unavailable, show an explicit
  unavailable/invalid status rather than inventing context.
- Handle empty vocabulary, missing file, malformed metadata and external edits
  safely; never create the file merely by opening the manager.
- Legacy `v1` entries are visible; their edit/conversion policy follows Step 0
  (recommended default: read-only until explicit conversion is approved).

Likely files: new manager view/controller under `src/ui` or `src/vocabulary`,
`src/main.ts`, `styles.css`, manager tests and fixtures.

Acceptance: read/search/context work on a copy/test Vault; no writes on open or
search; old records remain untouched.

## Step 6 — Edit and delete existing saved entries atomically

**Goal:** manage saved entries from the manager without corrupting surrounding
Markdown or other records.

Tasks:

- Allow edits only to the approved explanation fields of a selected entry;
  preserve its link title/anchor/dedupe identity. Revalidate all edited fields
  with the template schema before writing.
- Implement atomic single-entry update/delete using the latest file contents in
  `Vault.process`; identify the record by stable record ID plus the exact raw
  block inspected, and fail closed if the file changed meanwhile.
- Delete only the complete record block and its owned separator; preserve all
  other records and arbitrary user-authored Markdown byte-for-byte. Require an
  explicit confirmation before deletion.
- Refuse corrupt metadata or ambiguous record boundaries. Do not auto-migrate
  old `v1` records as a side effect of editing.

Likely files: repository/manager controller modules, new tests for
update/delete/concurrency/failure/byte preservation, query view only if shared
confirmation patterns are reused.

Acceptance: edit changes one record only; delete removes one record only;
failure leaves the original file unchanged; mismatched stale edits are refused.

## Step 7 — Reading-mode selection mapping and entry points

**Goal:** support selecting text in Obsidian reading view with an independently
verified path, without borrowing stale editor selections.

Tasks:

- First run a feasibility experiment in the real installed Obsidian 1.15.1
  using public preview DOM/selection APIs and a post-processor block-to-source
  mapping. Record what can be mapped to source ranges and what cannot.
- Implement a reading-mode capture adapter with a confidence/exactness result.
  Only a uniquely mapped selection may use the normal exact source-link/Save
  path. Text-only or ambiguous selections may query, but Save must display a
  clear location warning and require explicit user consent; unsupported cases
  must explain that no safe selection was obtained.
- Try a reading-view context entry only if a stable public mechanism works. Add
  a command-palette query entry as the fallback for both modes; do not hook
  private internals or reuse a previous word from editor selection state.
- Keep reading-mode failures from changing source or vocabulary files.

Likely files: new `src/selection/reading-mode.ts` adapter and/or public-entry
module, `src/main.ts`, query controller state for exactness/warning, styles and
tests. Runtime experiment notes go in compatibility docs.

Acceptance: reading view with a uniquely mapped word works; text-only case is
explicitly warned; true unsupported case reports and never saves; editor
mode/word behavior stays unchanged. If public APIs cannot meet this, stop and
report the gap instead of using private workarounds.

## Step 8 — Stronger anchors and invalid-anchor recovery

**Goal:** locate the original paragraph after benign edits or a missing Block ID,
without ever jumping silently to the wrong paragraph.

Tasks:

- Add only the hidden recovery data necessary for matching (for example a
  normalized paragraph fingerprint and limited surrounding clues) under the
  approved next metadata version; never add it to the visible entry fields.
- On resolving an entry/link, first use the existing exact Block ID. If missing
  or stale, search the source and support a result only when it is unique and
  passes the agreed threshold. Equal/ambiguous matches must report invalid or
  ambiguous.
- If relocating, explain whether it is exact or best-effort and never silently
  rewrite the original link or add a Block ID. Any optional repair needs a
  separate explicit user confirmation; otherwise report the failure only.
- Preserve files on all checks. Test source edits, deletions, moves, duplicate
  paragraphs and manually removed Block IDs; old records without recovery data
  keep their existing behavior.

Likely files: new pure locator/fingerprint module, `src/anchors/types.ts` and
source-link-service only where needed, vocabulary record/parser types, manager
or query warning UI, tests.

Acceptance: exact anchors still work; unique changed-paragraph match is offered
with clear confidence; ambiguous/missing targets are refused and no file is
modified without consent.

## Step 9 — Minimal settings completion

**Goal:** expose only settings that the approved Phase 3 behaviors actually
need; do not redesign the settings page or add unrelated preferences.

Tasks:

- Based on the Step 0 list, add minimal controls for Phase 3 behavior choices
  (for example enabling/retaining a template behavior only if that choice was
  approved). Reuse existing validation/store/SecretStorage separation.
- Update descriptions and labels for new behavior; keep existing settings and
  Block ID preference intact.
- Validate settings, persist non-sensitive values only, and verify restart
  behavior without losing old settings.

Likely files: `src/settings/types.ts`, `settings-tab.ts`, `settings/store.ts`,
settings tests and README.

Acceptance: default behavior matches the approved plan; old settings load
unchanged; invalid values are rejected without saving; no secret enters
`data.json`.

## Step 10 — Phase 3 regression and acceptance

**Goal:** prove all new features work together without breaking Phase 2.

Tasks:

- Run `npm.cmd run verify` (typecheck, all tests, build); add/retain unit tests
  for every new module. Run the real Obsidian 1.15.1 test Vault checks for each
  template, both editing and reading modes, Edit/Save/Cancel, manager
  read/search/edit/delete, anchor recovery and v1/v2 backward compatibility.
- Use local mock services only. Record actual Obsidian results separately from
  unit tests; note human visual review still required where relevant.
- Update README to describe only implemented Phase 3 behavior and its
  limitations. Add `docs/phase-3-acceptance.md` and update compatibility docs.
- Stop after reporting Phase 3. Phase 4 (real API verification, release security
  audit and packaging) starts only after separate approval.

## Main risks and gates

| Risk | Planned control |
|---|---|
| Phrase/sentence boundaries are ambiguous | Freeze rules in Step 0; explicit classification errors; no silent fallback to word |
| New template fields could break the five-item word format | Separate template contracts; word regression tests; shared presentation contract |
| Editing Markdown could corrupt records or user content | Stable record ID + inspected raw block, latest-content atomic update, byte-prefix preservation, confirmation for delete |
| Existing v1/v2 records lose compatibility | Versioned parser and dedupe tests; never rewrite legacy content; explicit legacy edit policy in Step 0 |
| Reading mode has no general public DOM-to-source mapping | Public-API feasibility gate; exact/warning/unsupported statuses; command-palette fallback; stop rather than private APIs |
| Anchor recovery can jump to the wrong duplicate paragraph | Exact ID first; unique high-confidence candidates only; ambiguous fails closed; no silent repair |
| Scope creeps into Phase 4 or new features | Steps limited to the six approved areas; real API and packaging excluded; each new behavior needs a Phase 3 acceptance criterion |

## Approval points before coding

1. Confirm the proposed visible fields for phrase and sentence templates and
   the three-template recognition rules.
2. Confirm the metadata version/compatibility policy, especially whether legacy
   `v1` entries remain read-only in the manager.
3. Confirm the minimal settings list needed by Phase 3.

No implementation starts until those decisions are approved and the step plan is
confirmed.
