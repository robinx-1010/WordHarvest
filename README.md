# AI Vocabulary Collector

An Obsidian desktop plugin. **Phase 2 is complete**: select one English word
while editing, right-click **AI 查词**, read a structured explanation in the
right sidebar, and explicitly Save it to a deduplicated Markdown vocabulary
file.

Phase 2 includes the Mock provider, DeepSeek and OpenAI-compatible request
boundaries, the settings page with SecretStorage API keys, the right-sidebar
query panel, and safe Markdown vocabulary storage. Editing/deleting existing
records, regeneration, streaming and any Phase 3 features are not part of this
milestone.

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
  its context, loading state, provider/model (or an explicit mock badge), the
  structured explanation, and Save/Cancel. Cancel, closing the panel, a new
  query, or a late response cannot cause an old result to be saved or overwrite
  a newer result. Save is disabled unless there is a valid result.
- **Auto Save** — off by default. When explicitly enabled, only a successful,
  validated result is handed to the same preparation and save path. Failures
  and non-exact link outcomes follow their normal warnings/errors.
- **Markdown storage** — default `AI Vocabulary/Vocabulary.md`. The folder and
  file are created only on the first valid save. Existing user Markdown is
  preserved byte-for-byte. Duplicate normalized English + source file + paragraph
  locator returns `duplicate`. Saves are serialized, use an atomic latest-content
  recheck, and keep metadata in comment-safe hidden markers.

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
   `.obsidian/plugins/ai-vocabulary-collector/`. If Community plugins is not
   enabled, enable it and confirm **AI Vocabulary Collector** is enabled. For a
   different vault, copy `main.js`, `manifest.json` and `styles.css` into
   `<that-vault>/.obsidian/plugins/ai-vocabulary-collector/`, then enable it.

3. **Point the plugin at the local fake.** Open Obsidian settings →
   Community plugins → **AI Vocabulary Collector**, then set:

   | Setting | Value |
   |---|---|
   | AI Provider | OpenAI 兼容 API |
   | Model | `mock-model` |
   | Base URL | `http://127.0.0.1:8787/v1` |
   | API Key | `mock-local-key` → click **保存密钥** |
   | Vocabulary Folder | `E2E Vocabulary` |
   | Vocabulary File | `Vocabulary.md` |
   | Default Language | `zh-CN` |
   | Auto Save | leave off |
   | Block ID preference | click **重置为首次询问** if it is not already unset |

   Click **保存设置** after editing the fields; the API Key has its own Save
   Key button. The page shows only a masked key after it is stored.

4. **Use a clean sample note.** If the sample was used before, restore its
   original text and clear the generated test folder first:

   ```powershell
   New-Item -ItemType Directory -Force .\test-vault\e2e-runtime | Out-Null
   Copy-Item .\tests\fixtures\e2e\article.md .\test-vault\e2e-runtime\article.md -Force
   Remove-Item -LiteralPath '.\test-vault\E2E Vocabulary' -Recurse -Force -ErrorAction SilentlyContinue
   ```

   Open `e2e-runtime/article.md` in the test vault, select the word
   `ubiquitous`, right-click and choose **AI 查词**. The right sidebar opens and
   shows a loading state; then you should see the local service's explanation
   with `openai-compatible · mock-model` and Save/Cancel. You can keep editing
   the note while the request is pending.

5. Click **Save**. The first save for a paragraph without a Block ID asks
   permission and previews the small marker. Choose **允许并继续** (on Obsidian
   1.15.1 that confirmation may be in the settings window). The article gets
   one appended `^vocab-…` marker and the vocabulary file is created. Click Save
   again or repeat the query and Save: the plugin reports a duplicate and does
   not add a second entry. Click **Cancel** during loading or after a result to
   discard it. Close the panel to discard an in-flight result as well.

6. Stop the fake server with **Ctrl+C**. Use **清除密钥** for the dummy key and
   restore the provider/model/base URL if you later want to use a real service.
   Clearing the key and switching back to DeepSeek is recommended when finished.

For a **real** service, choose DeepSeek (official endpoint
`https://api.deepseek.com`) or OpenAI-compatible with an HTTPS Base URL, then
enter your own API Key. This Phase 2 implementation was exercised against the
local mock over real HTTP, not against a live provider.

## Commands

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run verify
npm.cmd run mock:server
```

`npm.cmd run verify` runs type checking, the Vitest suite and the production
build. The build writes installable `main.js`. Dependencies, generated output
and isolated runtime state are ignored by Git. `tests/mock-openai-server.mjs` is
the loopback-only fake service used for manual and end-to-end verification.

## Storage and settings details

Default vocabulary destination is `AI Vocabulary/Vocabulary.md`; both are
configurable. Folder/file changes apply to the next save. Invalid paths,
absolute paths, `..`, non-Markdown filenames, invalid Model, or a non-empty
Base URL that is not HTTPS/loopback HTTP are rejected before saving settings.

Each readable entry contains the clickable English-word link, part of speech,
Chinese meaning, contextual meaning, explanation, English example and
translation, source context/heading/time, and hidden metadata. Markdown/HTML
characters in generated values are escaped. A malformed plugin metadata marker
stops the save without rewriting user content.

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

## Test vault

`test-vault/` is an isolated sample vault for development. Its `.obsidian`,
generated runtime notes and vocabulary output are ignored by Git. Keep using
this vault (or another throwaway copy); never point tests at personal notes.
