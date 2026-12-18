# WordHarvest

An Obsidian desktop plugin. **V1.0.0 is frozen with documented limitations**:
select one English word while editing, right-click **AI 查词**, review a concise
five-item explanation in the right sidebar, and explicitly Save it to a
deduplicated Markdown vocabulary file.

The optional Phase 3 expansion is retained as a deferred plan in
[docs/phase-3-plan.md](docs/phase-3-plan.md); it has not been implemented.
Phase 4 testing/packaging and V1 acceptance are recorded in
[docs/v1-acceptance-report.md](docs/v1-acceptance-report.md); V1 is not claimed
to pass every possible acceptance scenario (see known limitations below).
Future work ideas are tracked in [docs/v2-roadmap.md](docs/v2-roadmap.md).

Phase 2 includes test-only Mock data support under `tests/`, DeepSeek and
OpenAI-compatible request boundaries, the settings page with SecretStorage API
keys, the right-sidebar query panel, and safe Markdown vocabulary storage.
Test Mock code is not bundled into the production `main.js`. Editing/deleting
existing records, regeneration, streaming and any Phase 3 features are not part
of this milestone.

For installing the packaged V1 build in a test Vault, see
[INSTALL.md](INSTALL.md). The V1 package is local only and has not been uploaded
to GitHub or submitted to the Obsidian community directory.

## What works

- **Selection and context** — one English word (contractions and hyphenated
  words included), with surrounding punctuation removed. The panel records the
  file, raw/word ranges, nearest heading, paragraph and adjacent sentences.
  Empty, phrase/sentence, multiple, unsupported and mismatched selections return
  explicit Chinese messages.
- **Safe source links** — an existing ordinary-paragraph Block ID is reused. If
  one is missing, the plugin asks once before appending a small
  `vocab-<8 hex>` marker, remembers the choice, and can reset it in settings.
  Lists, quotes, tables, headings, code blocks and other non-ordinary structures
  are never auto-edited; they use an explicitly non-exact fallback link.
- **AI providers** — DeepSeek official API is the default; an OpenAI-compatible
  endpoint can be configured instead. Requests use Obsidian's `requestUrl`.
  Runtime validation rejects non-JSON, missing/extra/empty fields, truncated
  answers, HTTP errors, a different returned English word, timeouts and network
  failures. Nothing is saved on those failures.
- **API key safety** — API Keys are stored only through Obsidian SecretStorage,
  with separate keys per provider. Non-sensitive settings and the existing
  Block ID preference share one `data.json` object. The settings page can save,
  replace and clear a key without showing the complete value.
- **Query panel** — a reusable right-sidebar ItemView shows the selected word,
  loading/error state, and the same five-item structure as the saved entry:
  word title, 词性, 中文含义, 英文释义, and 例句 with its translation
  on the next line. Source metadata and Provider/Model labels are not shown in
  the result. Cancel, closing the panel, a new query, or a late response cannot
  cause an old result to be saved or overwrite a newer result. Save is disabled
  unless there is a valid result.
- **Auto Save** — off by default. When explicitly enabled, only a successful,
  validated result is handed to the same preparation and save path. Failures
  and non-exact link outcomes follow their normal warnings/errors.
- **Markdown storage** — default `WordHarvest/Vocabulary.md`. The folder and
  file are created only on the first valid save. Existing user Markdown is
  preserved byte-for-byte. New entries use the compact five-item layout and
  keep only locator/dedupe metadata in a comment-safe hidden marker. Duplicate
  normalized English + source file + paragraph locator returns `duplicate`.
  Saves are serialized and use an atomic latest-content recheck.

## Try it in the isolated test vault

> `test-vault/` is for development only. Never open or point these test steps at
> personal notes. The build in this repository is not a community-directory
> release yet.

The local mock service is a fake OpenAI-compatible HTTP server bound only to
`127.0.0.1`. It makes no external requests. Run all commands from the project
root in PowerShell.

1. **Start the local fake AI service** and leave that window open:

   ```powershell
   npm.cmd run mock:server
   ```

   It prints `http://127.0.0.1:8787/v1`. The only key it accepts is the public
   dummy `mock-local-key`. Never enter a real API key into this local service.

2. **Open the already prepared test vault** in Obsidian Desktop: choose
   **Open folder as a vault** and select
   `<project-root>/test-vault`.
   The plugin build is already in this vault's
   `.obsidian/plugins/wordharvest/`. If Community plugins is not
   enabled, enable it and confirm **WordHarvest** is enabled. For a
   different vault, copy `main.js`, `manifest.json` and `styles.css` into
   `<that-vault>/.obsidian/plugins/wordharvest/`, then enable it.

3. **Point the plugin at the local fake.** Open Obsidian settings →
   Community plugins → **WordHarvest**, then set:

   | Setting | Value |
   |---|---|
   | AI Provider | OpenAI 兼容 API |
   | Model | `mock-model` |
   | Base URL | `http://127.0.0.1:8787/v1` |
   | API Key | `mock-local-key` → click **保存密钥** |
   | Vocabulary Folder | `WordHarvest Layout Test` |
   | Vocabulary File | `Vocabulary.md` |
   | Default Language | `zh-CN` |
   | Auto Save | leave off |
   | Block ID preference | click **重置为首次询问** if it is not already unset |

   Click **保存设置** after editing the fields; the API Key has its own Save
   Key button. The page shows only a masked key after it is stored.

4. **Use a new sample note without touching existing records.** This step uses
   a separate `layout-runtime` note and `WordHarvest Layout Test` vocabulary
   folder so the earlier `E2E Vocabulary` test data is left alone:

   ```powershell
   New-Item -ItemType Directory -Force .\test-vault\layout-runtime | Out-Null
   Copy-Item .\tests\fixtures\e2e\article.md .\test-vault\layout-runtime\article.md -Force
   ```

   Open `layout-runtime/article.md` in the test vault, select the word
   `ubiquitous`, right-click and choose **AI 查词**. The right sidebar opens and
   shows a loading state; then you should see the five-item result and
   Save/Cancel. You can keep editing the note while the request is pending.

5. Click **Save**. The first save for a paragraph without a Block ID asks
   permission and previews the small marker. Choose **允许并继续** (on Obsidian
   1.15.1 that confirmation may be in the settings window). The article gets
   one appended `^vocab-…` marker and the new vocabulary file is created. Click Save
   again or repeat the query and Save: the plugin reports a duplicate and does
   not add a second entry. Click **Cancel** during loading or after a result to
   discard it. Close the panel to discard an in-flight result as well.

6. Stop the fake server with **Ctrl+C**. Use **清除密钥** for the dummy key and
   restore the provider/model/base URL if you later want to use a real service.
   Clearing the key and switching back to DeepSeek is recommended when finished.

For a **real** service, choose DeepSeek (official endpoint
`https://api.deepseek.com`) or OpenAI-compatible with an HTTPS Base URL, then
enter your own API Key. V1 was exercised by the user against the **DeepSeek
official API with model `deepseek-flash`** in the isolated `real-api-vault`:
the real query displayed and saved three results (`Obsidian`, `WordHarvest`,
`ubiquitous`), with no mock markers. OpenAI-compatible was verified only
against the loopback mock HTTP service, not a second live provider. The API
key was cleared after testing; no real key is stored in the project.

## V1 known limitations

These are observed limitations of the frozen V1 behavior. They are not fixed in
V1 and should not be treated as passing behavior:

1. **Exact positioning is not guaranteed.** A vocabulary entry whose source is
   a heading/file fallback opens the note (and heading if present), but may not
   reach the original paragraph. In the real DeepSeek test, all three saved
   entries were `heading-fallback` links.
2. **Numbered list selections do not prompt for a Block ID.** V1 only offers
   the Block ID consent flow for ordinary paragraphs. Lists, quotes, tables and
   other non-ordinary structures are never auto-edited; they use a non-exact
   fallback link instead. The real API test's list selections therefore
   produced no Block ID prompt; the query panel displayed a non-exact warning.
3. **Locators can become stale.** Existing precision depends on a stable Block
   ID; fallback links can become outdated after source edits. V1 has no richer
   fingerprint-based recovery or automatic link repair.
4. **No highlight-all-duplicates behavior.** Clicking a saved word does not
   highlight every occurrence of that word in the source note; it opens the
   stored link only.

The real-API smoke test confirmed a query, five-field result, Save, opening the
source note and Key clearing. Real-API duplicate prevention and Cancel were not
separately exercised in that session; they were verified with local mocks only.
See the [V1 acceptance report](docs/v1-acceptance-report.md) for the itemized
status.

## Commands

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run verify
npm.cmd run release
npm.cmd run mock:server
```

`npm.cmd run verify` runs type checking, the Vitest suite and the production
build. `npm.cmd run release` runs the same verification, checks version and
bundle boundaries, and writes the installable files, README, INSTALL guide,
SHA-256 checksums and ZIP under ignored `release/`. The production bundle
contains no test Mock provider or test hook; those remain under `tests/`.
Dependencies, generated output and isolated runtime state are ignored by Git.
`tests/mock-openai-server.mjs` is the loopback-only fake service used for
manual and end-to-end verification.

## Storage and settings details

Default vocabulary destination is `WordHarvest/Vocabulary.md`; both are
configurable. Folder/file changes apply to the next save. Invalid paths,
absolute paths, `..`, non-Markdown filenames, invalid Model, or a non-empty
Base URL that is not HTTPS/loopback HTTP are rejected before saving settings.

Each new (`v2`) readable entry contains only these five ordered items:

1. **English word** as the entry heading, itself an Obsidian internal link to
   the exact source paragraph through its Block ID.
2. **词性** — for example noun, verb, adjective.
3. **中文含义** — concise Chinese meaning.
4. **英文释义** — concise, natural English definition.
5. **例句** — an English example, followed by the Chinese translation on the
   next line.

The new `v2` hidden metadata contains only the record ID, word, normalized word,
source path, and source anchor (link/locator/Block ID/exactness). Context,
heading, source name, query time, language, Provider and Model are not written
into new records. Markdown/HTML characters in generated values are escaped. A
malformed plugin metadata marker stops the save without rewriting user content.

**Old `v1` records are kept readable and untouched.** The parser accepts both
`wordharvest-record:v1` and `v2`; old records still count for duplicate checks,
and new saves append `v2` entries after them without rewriting the old body.
Old `v1` entries keep their previous visible layout (they are not silently
migrated). A legacy duplicate returns the old record ID without modifying the
file. This protects existing vocabulary data until a future explicit migration
feature is requested.

The API Key is never written to plugin `data.json` or Markdown. SecretStorage
holds separate keys for `deepseek` and `openai-compatible`; replacing masks the
new value and clearing removes its usability. Request errors shown to the user
are categorized Chinese messages and do not include response bodies or keys.

## Development target

- Desktop Obsidian. Runtime behavior was verified in the isolated instance on
  **Obsidian 1.15.1**; SDK typings are 1.16.0 and the manifest baseline is
  `minAppVersion` 1.11.4.
- Node.js and all development tools are development-only prerequisites.
- See [Obsidian runtime compatibility](docs/obsidian-compatibility.md) for the
  verified public APIs and the integration defect found and fixed in Step 7.
- See [Phase 2 acceptance record](docs/phase-2-acceptance.md) for the checks,
  limitations and cleanup state.
- See the [V1 acceptance report](docs/v1-acceptance-report.md) for the final
  itemized acceptance status, known limitations, security checks and V1 package
  hash. [Phase 4 acceptance](docs/phase-4-acceptance.md) retains the earlier
  testing/packaging record.
- V2 planning inputs are in [docs/v2-roadmap.md](docs/v2-roadmap.md).
- The retained but unstarted Phase 3 plan is
  [Phase 3 implementation plan](docs/phase-3-plan.md).

## Test vault

`test-vault/` is an isolated sample vault for development. Its `.obsidian`,
generated runtime notes and vocabulary output are ignored by Git. Keep using
this vault (or another throwaway copy); never point tests at personal notes.
