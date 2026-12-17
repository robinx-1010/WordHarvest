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
