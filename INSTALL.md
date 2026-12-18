# WordHarvest installation and use

WordHarvest is a desktop Obsidian plugin that explains one selected English
word and saves a concise Markdown vocabulary entry. This guide covers installing
and using version **1.0.0 (V1)**, including first-time settings, network use,
privacy and backup. V1 has known location limitations listed below. WordHarvest
is released under the MIT License; see the project's [LICENSE](LICENSE).

## Requirements

- Obsidian Desktop with community plugins available. V1 was tested
  on Windows with Obsidian **1.15.1**.
- `manifest.json` declares `minAppVersion: 1.11.4`, but that lower version has
  not been exhaustively tested. Use 1.15.1 for the closest match to the tested
  environment.
- Try it in a disposable test Vault first. Back up a real Vault before using an
  API key or allowing the plugin to edit source paragraphs.

## Install from the release package

If WordHarvest is available in your Obsidian app under **Settings → Community
plugins → Browse**, you can install it from there and enable it. The manual
steps below cover a packaged build.

The release archive contains a `wordharvest/` folder with:

- `main.js` — built plugin
- `manifest.json` — plugin identity and compatibility metadata
- `styles.css` — plugin interface styles
- `README.md` — project overview and development notes
- `INSTALL.md` — this guide

1. Extract `wordharvest-1.0.0.zip`.
2. Put the extracted `wordharvest` folder inside your Vault:

   ```text
   <YourVault>/.obsidian/plugins/wordharvest/
   ```

   The final folder must contain `main.js`, `manifest.json` and `styles.css`
   directly. Do not put the ZIP file or an extra nested folder there.
3. Open that Vault in Obsidian Desktop. Open **Settings → Community plugins**,
   allow community plugins for this test Vault if prompted, and enable
   **WordHarvest**.

The release package intentionally does not include `tests/`, `test-vault/`,
`test-runtime/`, dependencies, local settings or the development mock service.

## First-time settings

Open **Settings → Community plugins → WordHarvest**.

### DeepSeek (default provider)

- AI Provider: **DeepSeek 官方 API（默认）**
- Model: the default is `deepseek-flash`; enter a model your account supports.
- Base URL: not needed for DeepSeek; the official endpoint is fixed.
- API Key: enter your own key and click **保存密钥**.

The Base URL and API Key are independent settings. Enter a real API Key only in
your own trusted Obsidian profile; never post it in a chat, issue or commit.
The plugin shows only a masked hint. You must supply your own API Key;
WordHarvest does not include a shared key, account or free quota, and provider
usage may be billed according to that provider's terms.

### OpenAI-compatible local model/gateway

Select **OpenAI 兼容 API**, fill in the provider’s Model and Base URL, and save
its separate API Key. Remote endpoints must use HTTPS. HTTP is allowed only for
loopback addresses such as `localhost` or `127.0.0.1` for a local model or
local mock service. Only send data to a server you trust.

### Other settings

- **Vocabulary Folder / Vocabulary File**: default `WordHarvest/Vocabulary.md`.
  The folder and file are created only after a valid Save.
- **Default Language**: default `zh-CN`. It is sent to the provider as the
  target language for the Chinese fields.
- **Auto Save**: off by default. When enabled, a successfully validated result
  may be saved automatically. Keep it off for initial testing.
- **Block ID preference**: reset it if you want the next ordinary paragraph to
  prompt again. A deliberately dismissed dialog never counts as consent.

Click **保存设置** after editing fields; the API Key has its own Save Key
button. Clear the key from the same page when finished testing.

## Use

1. Open a Markdown note in editing mode (source or Live Preview).
2. Select one English word and right-click; choose **AI 查词**.
3. Wait for the right sidebar. It shows the word, 词性, 中文含义, 英文释义 and
   例句 with its Chinese translation below. Use **Cancel** to discard a result.
4. Click **Save**. For a paragraph without a Block ID the plugin asks once
   before appending a small `^vocab-…` marker. Decline if you do not want the
   source edited; the plugin then uses a non-exact fallback link and reports the
   limitation.
5. On a later save of the same normalized word in the same source paragraph,
   the plugin reports a duplicate instead of adding another record. A distinct
   article or paragraph can have its own entry.

The English word is an internal link to the source paragraph. Clicking it in
Obsidian should open the original note at that Block ID. If a source link is
non-exact, the saved entry still uses the fallback link and a save warning is
shown in the panel.

## Data, privacy and security

- The API Key is stored in Obsidian SecretStorage, not in plugin `data.json`,
  Markdown or the built plugin files. SecretStorage is an operating-system
  protection, not a guarantee against every backup, sync or local compromise.
  Do not sync or share the Obsidian profile if you do not trust that destination.
- A real lookup sends the selected word, requested language, nearest heading,
  paragraph context and nearby sentences to the configured API endpoint. Do not
  query confidential notes through a third-party service you do not trust.
- The plugin has no telemetry or automatic upload. Only the provider endpoint
  you configure receives a request when you click AI 查词/use an allowed Auto
  Save flow.
- Never commit `data.json`, API keys, Obsidian profiles or screenshots showing
  secrets. This project intentionally ignores those local runtime files.
- Review the generated vocabulary Markdown and source paragraph. Keep backups
  before enabling Auto Save or Block ID edits on important notes.

## Current scope and known limits

- Single English word only. Phrase/sentence templates, result Edit, a standalone
  vocabulary manager, reading-mode selection, richer anchor recovery and
  related settings are deferred in the retained Phase 3 plan.
- **Exact positioning is not guaranteed.** Entries with an exact Block ID work;
  heading/file fallback entries may open only the article (or heading), not the
  original paragraph. The real DeepSeek test produced heading-fallback links.
- **Numbered lists do not prompt for a Block ID.** V1 only offers first-use
  Block ID consent for ordinary paragraphs. Lists, quotes, tables and other
  non-ordinary structures are not auto-edited and instead use non-exact
  fallback links with a warning.
- **Locators can become stale.** V1 depends on existing Block IDs and fallback
  links; it cannot guarantee positioning after source edits and has no
  fingerprint recovery or automatic repair.
- **No highlight-all-duplicates.** Clicking a saved word does not highlight every
  occurrence of the same word in the source note.
- Existing `v1` vocabulary entries remain readable and deduplicable but keep
  their old visible layout. New saves use compact `v2` entries. Old records are
  not deleted or rewritten automatically; there is no automatic migration.
- V1 is desktop-only. No guarantee is made for unsupported Obsidian versions,
  mobile, other operating systems or AI providers that have not been verified.
- A user-configured real DeepSeek query with `deepseek-flash` produced three
  saved entries. The user also manually verified in an independently installed
  V1.0.0 that saving an existing word again does not add a duplicate entry and
  that Cancel does not save the current result. These are user manual results;
  no new automated log or screenshot was added for them. See the project's
  [V1 acceptance report](docs/v1-acceptance-report.md) for the full status.

## Backup and uninstall

- Back up both your source note and the configured vocabulary file before
  testing edits. Existing ordinary Markdown outside WordHarvest records is
  preserved byte-for-byte when records are appended.
- To uninstall, disable/remove the plugin in Obsidian and delete
  `<Vault>/.obsidian/plugins/wordharvest/`. Your vocabulary Markdown remains;
  remove it manually only if you intend to delete those entries.
- To reset plugin state for a test Vault, remove its
  `.obsidian/plugins/wordharvest/data.json` and clear the stored keys in the
  plugin settings. Do not copy another person's `data.json`.

## License

MIT License, Copyright (c) 2026 WordHarvest Contributors. See the repository's
[LICENSE](LICENSE).
