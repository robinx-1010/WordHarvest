# WordHarvest

WordHarvest is a desktop-only Obsidian plugin for learning English vocabulary
from the notes you read. Select one English word in a Markdown note, open the
right-sidebar explanation panel, review a concise five-item result, and save it
to a deduplicated Markdown vocabulary file with a link back to its source.

This repository contains **WordHarvest V1.0.0**, licensed under the
[MIT License](LICENSE).

## Installation

WordHarvest runs in **Obsidian Desktop** and requires an AI provider configured
by you. Detailed installation, settings and privacy instructions are in
[INSTALL.md](INSTALL.md).

- **From the Obsidian Community plugins browser:** if WordHarvest is available
  in your Obsidian app, open **Settings → Community plugins → Browse**, search
  for WordHarvest, install it and enable it.
- **From a packaged build:** extract `wordharvest-1.0.0.zip`, place its
  `wordharvest/` folder at
  `<YourVault>/.obsidian/plugins/wordharvest/`, then enable **WordHarvest** in
  Community plugins. The folder must contain `main.js`, `manifest.json` and
  `styles.css` directly. Follow [INSTALL.md](INSTALL.md) for the full steps.
- **From source:** Node.js and npm are development-only prerequisites. Run
  `npm.cmd ci` and `npm.cmd run build`, then place the generated `main.js`,
  `manifest.json` and `styles.css` in the plugin folder above.

## Features

- **Single-word selection** — one English word from the Markdown editor,
  including contractions and hyphenated words, with surrounding punctuation
  removed. Empty, multi-selection, phrase/sentence, unsupported and mismatched
  selections show explicit Chinese messages.
- **AI explanation panel** — a right-sidebar view shows the word, 词性, 中文含义,
  英文释义, and an English 例句 with its Chinese translation on the next line.
  Loading, error, Save and Cancel states are handled explicitly.
- **Save and Cancel** — Save is disabled until a validated result exists.
  Cancel discards the current query/result; unloading or a newer query prevents
  a late response from overwriting the current state.
- **Deduplicated Markdown vocabulary** — the default destination is
  `WordHarvest/Vocabulary.md`, created only after the first valid save. Existing
  Markdown is preserved. Saving the same normalized word for the same source
  paragraph and locator reports a duplicate instead of adding another entry.
- **Source links with consent** — an existing ordinary-paragraph Block ID is
  reused. If none exists, the plugin asks once before appending a small
  `vocab-<8 hex>` marker and remembers that choice. Lists, quotes, tables,
  headings and code blocks are never auto-edited; they use a non-exact fallback
  link and show a warning. See the known limitations below.
- **Configurable provider and safe key handling** — DeepSeek official API is
  the default; an OpenAI-compatible endpoint can be configured. API Keys are
  stored in Obsidian SecretStorage and the settings page only displays a masked
  hint.
- **Optional Auto Save** — off by default. When enabled, only a successful,
  validated result is handed to the normal preparation and save path.

## Usage

1. Open a Markdown note in editing mode (source or Live Preview) and select one
   English word.
2. Right-click and choose **AI 查词**. The explanation opens in the right
   sidebar.
3. Review the word, 词性, 中文含义, 英文释义, and 例句 (with the Chinese
   translation below it). Click **Cancel** to discard it.
4. Click **Save**. For an ordinary paragraph without a Block ID, confirm the
   first-use Block ID prompt to append the marker. If you decline, the entry
   uses a non-exact fallback link and reports that limitation.
5. Later saves of the same word in the same source paragraph report a duplicate
   and do not add another record. Clicking the saved English word opens the
   source note through its stored link. A heading/file fallback may reach only
   the article or heading, not the exact paragraph.

Open **Settings → Community plugins → WordHarvest** to configure the provider,
model, API Key, vocabulary path, default language, Auto Save and Block ID
preference. See [INSTALL.md](INSTALL.md) for the details of each setting.

## Network requests and privacy

WordHarvest sends a request only when you trigger a word lookup; the configured
AI service must be able to respond for a result to appear. It sends the request
through Obsidian's `requestUrl` to the AI endpoint you configured:

- **DeepSeek official API** at `https://api.deepseek.com` (the default), or
- the **OpenAI-compatible endpoint** whose HTTPS Base URL you enter (HTTP is
  permitted only for loopback addresses such as `localhost` or `127.0.0.1` for
  a local model/service).

The request contains the data needed to generate a context-aware definition
and example: the **selected English word**, the **requested language**, the
**nearest heading** (article or section title when available), the **paragraph
containing the word**, and the **current, previous and next sentences**. It
also sends your API Key in the authorization header to that same configured
endpoint. The system prompt asks the service to return the word's part of
speech, Chinese meaning, English definition, and an English example with a
Chinese translation.

Do not query confidential notes through an AI service you do not trust. The
plugin has no telemetry or automatic upload to other services. It does not
store your API Key in `data.json`, Markdown, or the built plugin files; see
[INSTALL.md](INSTALL.md#data-privacy-and-security) for the full privacy and
security notes.

## API Key and settings

**You must supply and configure your own API Key.** WordHarvest does not include
a shared key, account or free quota. Use a key for the provider you selected,
click **保存密钥** in the plugin settings, and save the settings. Depending on
your provider, usage may incur charges; check its terms.

DeepSeek is the default provider and uses the fixed official endpoint. For an
OpenAI-compatible service, enter its Model and HTTPS Base URL. Remote endpoints
must use HTTPS; HTTP is only accepted for loopback/local addresses. The plugin
shows only a masked key hint. Click **清除密钥** when you no longer want the key
available to the plugin. See [INSTALL.md](INSTALL.md) for setup steps and the
full list of settings.

## V1.0.0 known limitations

These behavior limits are part of frozen V1.0.0 and are not claimed as fixed:

1. **Exact paragraph positioning is not guaranteed.** Existing ordinary
   paragraphs with a Block ID can be targeted exactly. A heading/file fallback
   opens the note (and heading if present) but may not reach the original
   paragraph. The real DeepSeek test's three saved entries were
   `heading-fallback` links.
2. **Numbered list selections do not prompt for a Block ID.** V1 only offers
   first-use Block ID consent for ordinary paragraphs. Lists, quotes, tables
   and other non-ordinary structures are never auto-edited; they use a
   non-exact fallback link and a warning.
3. **Locators can become stale.** Precision depends on an existing Block ID;
   fallback links can become outdated after source edits. V1 has no
   fingerprint-based recovery or automatic link repair.
4. **No highlight-all-duplicates behavior.** Clicking a saved word opens its
   stored source link; it does not highlight every occurrence of that word in
   the source note.
5. **Scope:** single English words only. Phrase/sentence templates, result
   Edit, a standalone vocabulary manager, reading-mode selection and richer
   anchor recovery are deferred; see [docs/v2-roadmap.md](docs/v2-roadmap.md).
   The retained Phase 3 design is [docs/phase-3-plan.md](docs/phase-3-plan.md).

Older `v1` vocabulary entries remain readable and deduplicable with their old
visible layout. New saves use the compact `v2` format; old records are not
deleted or rewritten automatically. Runtime behavior was verified on Windows
Obsidian **1.15.1**; `minAppVersion` is `1.11.4` but lower versions are not
exhaustively tested. Mobile is out of scope (`isDesktopOnly: true`). The
OpenAI-compatible path was tested only against a loopback mock service; live
testing covered DeepSeek official API with `deepseek-flash`.

## Verification

- Automated checks on V1.0.0: TypeScript type checking passed; **14 test files,
  190 tests passed**; esbuild production build passed.
- Real DeepSeek official API check with `deepseek-flash`: query, five-field
  display, Save, opening the source note and API Key handling passed. A saved
  entry's visible content and no mock markers were checked in the isolated
  test Vault.
- The user manually verified, in an independently installed V1.0.0 through the
  actual Obsidian interface, that saving an existing word again does not add a
  duplicate entry and that **Cancel** does not save the current query result.
  These two are user manual results; no new automated log or screenshot was
  added for them.
- Exact paragraph positioning for the list-derived entries did **not** pass;
  that limitation and the numbered-list Block ID behavior remain documented
  above. See [docs/v1-acceptance-report.md](docs/v1-acceptance-report.md) for
  the itemized status, evidence, security audit and frozen artifact hashes.

## Development and testing

The production bundle is generated from `src/main.ts`; do not edit `main.js`
directly. Node.js and the packages in `package.json` are development-only
prerequisites. Run commands from the project root in PowerShell:

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run verify
npm.cmd run mock:server
```

`npm.cmd run verify` runs type checking, the Vitest suite and the production
build. `npm.cmd run release` additionally checks version/bundle boundaries and
builds the installable files, README, INSTALL guide and SHA-256 checksums under
ignored `release/`. The production bundle contains no Mock provider or test
hook; Mock support lives under `tests/`. Dependencies, generated output,
`data.json`, logs, `test-runtime/` and local test-vault state are ignored by
Git.

### Local mock walkthrough

This optional development walkthrough uses the repository's ignored
`test-vault/` only. Never point these steps at personal notes. The local mock
server is a loopback-only fake OpenAI-compatible HTTP service; it makes no
external requests. It accepts only the public dummy key `mock-local-key`;
never enter a real API key into it.

1. Start the fake service with `npm.cmd run mock:server`. It prints
   `http://127.0.0.1:8787/v1`.
2. In Obsidian Desktop choose **Open folder as a vault** and select the
   repository's `test-vault/` folder. Confirm **WordHarvest** is enabled in
   Community plugins. For a different vault, copy `main.js`, `manifest.json`
   and `styles.css` into
   `<that-vault>/.obsidian/plugins/wordharvest/`.
3. Open Obsidian settings → Community plugins → **WordHarvest** and set AI
   Provider to **OpenAI 兼容 API**, Model to `mock-model`, Base URL to
   `http://127.0.0.1:8787/v1`, API Key to `mock-local-key` and click **保存密钥**.
   Use Vocabulary Folder `WordHarvest Layout Test`, file `Vocabulary.md`,
   language `zh-CN`, and leave Auto Save off. Save the settings.
4. Copy `tests/fixtures/e2e/article.md` into a new
   `test-vault/layout-runtime/article.md`, open it in the editing view, select
   `ubiquitous`, right-click and choose **AI 查词**. Review the five-item
   result. Clicking **Cancel** discards it without writing a record.
5. Click **Save**. For a new ordinary paragraph the first-use Block ID consent
   prompt appears; choosing **允许并继续** appends a `^vocab-…` marker. Saving
   the same word/source again reports a duplicate without adding another entry.
6. Stop the mock server with Ctrl+C. Clear the dummy API Key and restore your
   real settings before using a real provider.

For a real provider, select DeepSeek or fill in a trusted OpenAI-compatible
HTTPS endpoint, then enter your own API Key and follow the same lookup/save
steps. If an API error occurs, review the panel's Chinese error message and
the settings; do not paste a key into logs, issues or screenshots.

## Storage format details

The default vocabulary destination is `WordHarvest/Vocabulary.md`; both folder
and filename are configurable. Invalid paths, absolute paths, `..`,
non-Markdown filenames, invalid Model values and remote plain HTTP URLs are
rejected before settings are saved. Folder/file changes apply to the next save.

Each new readable `v2` entry has these five ordered items:

1. The **English word** as its heading, linked to the source note's stored
   anchor (a Block ID when exact; otherwise a fallback).
2. **词性** — for example noun, verb or adjective.
3. **中文含义** — a concise Chinese meaning.
4. **英文释义** — a concise natural English definition.
5. **例句** — an English example followed by its Chinese translation on the
   next line.

The hidden `v2` metadata contains the record ID, word, normalized word, source
path and source anchor information. Generated Markdown/HTML characters are
escaped. Malformed plugin metadata stops the save without rewriting user
content. Old `v1` records stay readable, are included in duplicate checks, and
keep their previous visible layout; there is no automatic migration.

## Documentation and license

- [INSTALL.md](INSTALL.md) — installation, settings, usage, privacy and uninstall.
- [V1 acceptance report](docs/v1-acceptance-report.md) — itemized acceptance
  status, known limitations, security checks and artifact hashes.
- [Obsidian runtime compatibility](docs/obsidian-compatibility.md),
  [Phase 2 acceptance record](docs/phase-2-acceptance.md) and
  [Phase 4 acceptance record](docs/phase-4-acceptance.md) — development history.
- [V2 planning notes](docs/v2-roadmap.md) and the retained
  [Phase 3 implementation plan](docs/phase-3-plan.md) — not implemented in V1.

WordHarvest is licensed under the [MIT License](LICENSE):
Copyright (c) 2026 WordHarvest Contributors.
