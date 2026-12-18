# Phase 2 acceptance record

Date: 2026-12-17 (Asia/Shanghai). Runtime: isolated Obsidian Desktop 1.15.1
with a separate test-runtime profile and the project's ignored `test-vault/`.
No personal vault was opened.

## Result

**Phase 2 Steps 0–7 completed. No known unresolved defect.** Real external AI
providers were not called because no real API key was used; their request and
response boundary is tested, and the full HTTP path was exercised against the
project's local OpenAI-compatible mock. Phase 3 editing/deletion was not started.

The plugin is now named **WordHarvest**, with Plugin ID `wordharvest` and package
name `wordharvest`. Default storage is `WordHarvest/Vocabulary.md`; generated
Markdown, hidden record IDs/metadata, query view identifiers, SecretStorage
keys and CSS class prefixes all use the new name. The project folder itself was
also renamed to `wordharvest`, with README and test-profile path references
updated. Because the plugin had not been released or
installed in a formal vault, the isolated test data was refreshed instead of
adding a legacy identifier compatibility layer.

## Automated checks

| Point | Test files | Tests | Result |
|---|---:|---:|---|
| Steps 0–4 before this authorization | 8 | 121 | passed |
| Step 5 settings, secrets, provider protocol | 11 | 165 | passed |
| Step 6 query controller and lifecycle | 12 | 181 | passed |
| After the Step 7 source-save integration fix | 12 | 181 | passed |
| Final `npm.cmd run verify` | 12 | 181 | typecheck + tests + build passed |

New Step 5–7 test areas include settings defaults/migration/preservation,
Base URL and path validation, SecretStorage save/replace/clear/masking,
DeepSeek and compatibility request bodies, no key in body, HTTP status/error
mapping, invalid/missing/extra/truncated JSON rejection, English-word mismatch,
network/timeout failures, mock provider labelling, query stale-response
handling, Cancel/reset, double Save, Auto Save, save retry/error/duplicate and
warnings.

## Real Obsidian 1.15.1 checks

### Step 5

- All settings fields rendered in the settings tab; Provider, Model, Base URL,
  Folder, File, Language, Auto Save and API Key controls worked through the
  plugin's setting store/UI. Invalid remote HTTP was rejected without changing
  working settings; loopback HTTP and HTTPS validation rules hold.
- A public dummy key was saved to SecretStorage, masked, replaced and cleared.
  `data.json` held only non-sensitive fields and retained `blockIdPermission`.
  The saved key remained usable after reload and never appeared in
  `data.json` or Markdown.

### Step 6

- Official right-click **AI 查词** opened one reusable right-sidebar ItemView.
- Loading state kept Save disabled and editing/undo possible. Cancel and
  closing the panel discarded results and late responses caused no save.
- Fast query B remained in the panel/state after slow query A returned.
- Success showed all six structured fields and Save/Cancel with no Edit.
  Two immediate Save clicks produced exactly one new record; afterward Save
  was disabled and showed the path/entry number.

### Step 7

- Loopback mock service `http://127.0.0.1:8787/v1` exercised the real
  `requestUrl` transport with `openai-compatible`, `mock-model`, and a
  SecretStorage dummy key. Obsidian never called DeepSeek or any external URL
  in this test.
- Clean first Save with Block ID authorization saved one record and one valid
  Block ID. Duplicate retry left the vocabulary at one record. A non-JSON
  response displayed `INVALID_RESULT`, disabled Save and changed no files.
- Loopback-only listener, no key in `data.json`/notes/vocabulary, no debug
  logging in production source. Details are in
  [Obsidian runtime compatibility](obsidian-compatibility.md).

## Defect found and resolution

The first full Step 7 save exposed that a Block ID written by
`editor.transaction` to a non-active Markdown view stayed only in the editor
buffer; the view's `getViewData()` returned cached old text, so metadata cache
never confirmed the link. The save safely failed without a vocabulary file.
Calling `save()` without syncing the view could revert the inserted marker; that
intermediate attempt was rejected. The final fix uses the public
`setViewData(verifiedUpdatedText, false)` only when needed, verifies both view
and editor contain that exact text, then awaits `save()` before the original
subpath check. The clean E2E was repeated and returned `saved`.

## Scope and remaining verification limits

- Real DeepSeek/OpenAI-compatible internet requests are not live-tested; this
  milestone used local mock data and fixed HTTP protocol tests only.
- No retry/backoff, streaming, request cancellation at the socket level (late
  responses are ignored and cannot save), prompt customization, or record
  editing/deleting exists.
- Auto Save is opt-in and off by default. No automatic save happens for
  failure, invalid structure, a cancelled/reset query, or non-exact status
  except the documented fallback result with an explicit warning.
- Phase 3 has not been started.

## Cleanup after acceptance

The test server and isolated Obsidian instance were stopped. Dummy keys were
cleared in the isolated SecretStorage; plugin settings were restored to
defaults. Generated E2E notes/vocabulary were cleaned from the ignored test
Vault, while the repeatable fixture and local mock server script remain in
`tests/`. Personal notes were never accessed.

## Follow-up: concise five-item word entry and panel layout

Date: 2026-12-18. This is a Phase 2 structure/interface refinement only; Phase 3
was not started, no live AI API was used, and the plugin was not published.

### Implemented

- `WordExplanation` now has exactly six values:
  `english`, `partOfSpeech`, `chineseMeaning`, `englishMeaning`, `example`,
  `exampleTranslation`. The model prompt/validator, Mock provider and local
  mock service all use this shape; old seven-field AI responses are rejected.
- A shared pure `buildWordEntryDisplay()` supplies both the query result and the
  Markdown renderer: word title first, then 词性, 中文含义, 英文释义, and 例句
  with its Chinese translation on the immediately following line. The panel
  and saved entry no longer render contextual meaning, a standalone context
  quote, source/heading metadata, query time, Provider/Model, or extra fields.
- New saves write `wordharvest-record:v2`. New hidden v2 metadata is deliberately
  minimal: recordId, word, normalizedWord, sourcePath, and anchor
  (link/subpath/blockId/resolution/exact/locator). Context, heading, source name,
  time, language, Provider and Model are omitted from new hidden metadata.
- Legacy `wordharvest-record:v1` records remain readable and continue to
  participate in dedupe. They are not migrated, rewritten or deleted. A duplicate
  returns the old record ID with file bytes unchanged; a distinct new save
  appends v2 after the old bytes. Unknown record versions or malformed metadata
  still stop the save without modification.

### Automated verification

| Check | Files | Tests | Result |
|---|---:|---:|---|
| Final `npm.cmd run verify` after refinement | 13 | 188 | typecheck, all tests, build passed |

New/updated tests verify the exact visible lines (only five items), field order
and labels shared by panel/Markdown, new English-definition prompt and strict
six-field AI result validation, lean v2 metadata keys, v1 parse/compatibility,
cross-version duplicate detection, byte-for-byte preservation, v2 append after
v1, Save/duplicate/Cancel controller behavior, and unchanged escaping.

### Actual Obsidian 1.15.1 runtime verification

The new build was loaded into an isolated fresh profile against the project
test Vault, using the updated loopback mock service on port 8788 and a separate
vocabulary folder `WordHarvest Layout Acceptance`. The existing
`E2E Vocabulary/Vocabulary.md` (4 legacy v1 records) was used as a read-only
safety baseline: its SHA-256 remained
`FDBA05A814A16FF63B29FD9A4FC855385209CF904D7B103C1A7B83EB43E0E2D7`
before and after the runtime checks.

- The actual query panel DOM showed the word title followed by exactly four
  `.wordharvest-result-field` groups labeled 词性, 中文含义, 英文释义, 例句.
  The example field had two block paragraphs; the second carried
  `.wordharvest-example-translation`. Old source/context/selection/Provider
  badge elements were absent. The actual window screenshot confirms the layout.
- Clicking Save created `WordHarvest Layout Acceptance/Vocabulary.md` with one
  `v2` marker and visible body containing only the approved five items. The
  source gained one Block ID (`^vocab-7b1cb3f1`); the heading link was
  `[[layout-runtime/article#^vocab-7b1cb3f1|ubiquitous]]`. Decoding v2 metadata
  produced exactly the six keys listed above and anchor keys only; no old
  context/time/provider/model keys were present.
- In the real reading view, the English word rendered as `a.internal-link`
  with `data-href="layout-runtime/article#^vocab-7b1cb3f1"`. The rendered example
  list item contained a `<br>` before its Chinese translation. Old labels were
  absent from rendered text.
- Clicking that English-word link switched the active view to
  `layout-runtime/article.md` in reading mode. `metadataCache` mapped the Block ID
  to the paragraph on line 4; after render, the target paragraph was visible in
  the viewport near the top. This verifies exact Block-ID navigation, not merely
  opening the article file.
- A repeated query/Save of `ubiquitous` returned `duplicate`; the new vocabulary
  file hash was identical before/after and still had one v2 marker. Querying
  `resilient` and clicking Cancel cleared the result and left both vocab and
  source hashes unchanged (source had one Block ID only).

### Evidence and manual validation still needed

The runtime evidence screenshots are saved outside Git in the session workspace:
`wordharvest-new-layout-panel.png`, `wordharvest-new-layout-reading.png`, and
`wordharvest-new-layout-link-target.png`.

The automated/DevTools observations above are actual Obsidian DOM checks, but
they do not replace a human aesthetic review. Please open the new-format
acceptance note/file in the test Vault, inspect spacing and line wrapping at
your normal zoom/font, click the word link yourself, then try a fresh
query/Save/Cancel using the README layout-test steps. Old v1 entries will keep
their old visible layout; only new saves use the compact layout. Automatic
migration of existing v1 entries was intentionally not implemented in this
round.
