# Obsidian runtime compatibility

## Compatibility rule

The installed Obsidian runtime, **1.15.1**, is the acceptance baseline. The
project currently installs the `obsidian` 1.16.0 package for TypeScript
declarations only. A successful type check therefore does not prove that a
binding exists or behaves the same way in the installed 1.15.1 runtime.

Before using an Obsidian API in later steps:

1. Check its `@since` version in `node_modules/obsidian/obsidian.d.ts`.
2. Prefer public APIs available by 1.15.1, or implement and test a fallback.
3. For a newly used API, verify the actual method or event in the isolated
   1.15.1 test instance before relying on it.
4. Do not use private or undocumented Obsidian internals as production
   dependencies.

Examples declared as 1.16.0-only in the installed typings and intentionally
**not used** in Step 1: `FileManager.createNewNote` and the `property-menu`
workspace event. Their presence in the typings is not evidence that 1.15.1
supports them.

## Step 1 subset verified in the real runtime

The Step 1 skeleton imports and uses only this small public subset:

| Public API | How Step 1 uses it | Observed on Obsidian 1.15.1 |
|---|---|---|
| `Plugin` | default export base class | Plugin object loaded by Obsidian from `wordharvest/main.js` |
| `Plugin.addSettingTab` | registers the placeholder settings tab | `app.setting.pluginTabs` contains the tab with the expected ID and name |
| `PluginSettingTab` | placeholder settings page; `display()` called by Obsidian | Heading and placeholder note rendered; tab reported as connected to the settings view |
| `App` | passed to the settings-tab constructor | `plugin.app` was the live Obsidian app object |
| `Notice` | shows the plugin-loaded message | DOM notice contained `WordHarvest 已加载` after reload |
| Obsidian DOM helpers `containerEl.empty()` / `createEl()` | render the placeholder page | Both executed and produced the expected `<h2>` and `<p>` in the real settings view |

These base classes and methods were present before 1.15.1; the runtime check is
the acceptance evidence, not only the type-check result.

## Isolated runtime verification

- Obsidian executable: installed Obsidian desktop 1.15.1.
- Test vault: this project's `test-vault/`, not a personal vault.
- Test user-data profile: this project's ignored `test-runtime/` directory.
- The real window title and renderer user agent reported Obsidian 1.15.1.
- The live vault name was `test-vault`, and its resolved vault path was inside
  this project.
- Disabling the plugin removed its loaded instance. Re-enabling it restored the
  loaded instance, registered its settings tab, rendered the placeholder text,
  and showed the load notice.
- The debugging session observed no uncaught runtime exceptions and no error
  log entries during the reload check.
- The test plugin contains no network request, API-key access, note writes, or
  vocabulary writes in Step 1.

This record covers the Step 1 skeleton, the Step 2 read-only selection capture,
and the Step 3 source-link preparation. Later APIs must be checked again when
they are introduced.

## Step 2 selection APIs verified in the real runtime

The production plugin reads the editor with these public methods and registers
one `workspace.on("editor-menu", ...)` listener with `registerEvent`. It does not
call a method that edits the selection or document.

| Public API | How Step 2 uses it | Observed on Obsidian 1.15.1 |
|---|---|---|
| `Workspace.on("editor-menu", ...)` | read-only capture of the context-menu selection | Listener ran for the real workspace event in the isolated test vault |
| `Editor.getSelection()` | exact raw selected text | Correct for forward and backward selections, including quotes and contractions |
| `Editor.getCursor("anchor" / "head")` | determine direction and normalized range | Forward and backward selections produced the expected direction and line/column range |
| `Editor.listSelections()` | reject more than one selection in the capture layer | Exposed one main selection; the pure capture layer rejects multiple selections |
| `Editor.getValue()` | current, including unsaved, editor text for context | Extracted the expected multi-line paragraph without saving the note |
| `Editor.posToOffset(...)` | source offsets for the selection | Offsets matched the real editor text and our computed token range |
| `Workspace.trigger(...)` in the test harness only | invoke the registered menu event in the isolated test instance | The plugin's `editor-menu` callback stored the expected snapshot |

The real test note was `test-vault/selection-smoke.md`. The live event checks
covered:

- `ubiquitous` in a two-line paragraph: nearest heading `Context`, correct
  paragraph range, current sentence and next sentence.
- Backward selection of `communicate`: original direction preserved, previous,
  current and next sentences extracted correctly.
- `"well-known"` with surrounding quotes: raw selection kept intact while the
  word range excluded the quotes; normalized lookup form `well-known`.
- `Don't`: apostrophe preserved in the word and normalized form.
- A phrase, a full-sentence-like selection, and a collapsed selection: each
  returned its explicit issue code and message.
- In every case the editor text and selection were unchanged after capture.
- The isolated debugging session observed no uncaught exceptions or error log
  entries.

Obsidian's `Editor.setSelection(...)` was used by the test harness only to set
up those selection cases. It is not called by the plugin.

## Step 3 source-link APIs verified in the real runtime

The Step 3 layer uses the following public APIs. All were exercised in the
isolated Obsidian 1.15.1 test vault; these checks go beyond the type package.

| Public API | How Step 3 uses it | Observed on Obsidian 1.15.1 |
|---|---|---|
| `Modal`, `Setting`, `ButtonComponent` | first-use Block ID confirmation with two explicit choices | Native dialog rendered the paragraph, proposed marker, both buttons, and explicit deny persisted |
| `Plugin.loadData` / `saveData` | Vault-scoped Block ID permission | `data.json` stored only `blockIdPermission`; allow survived real plugin disable/re-enable |
| `Editor.transaction` | minimal insertion at the paragraph's last line | Undo removed exactly the added marker and redo restored it; surrounding text stayed intact |
| `Vault.read` / `Vault.process` | read and atomically update a closed source file | A closed test note gained exactly one verified marker through the Vault path |
| `Vault.getFileByPath` | resolve the captured source file | Resolved only project test-vault paths during verification |
| `MetadataCache.getFileCache` | inspect current headings and blocks | New block became available in the cache and existing block was found |
| `resolveSubpath` | validate `#^id` and `#Heading` targets | Existing block, newly added block, and heading fallback resolved; changed target did not get a false exact link |
| `FileManager.generateMarkdownLink` | produce internal links using Obsidian preferences | Produced `[[ordinary#^vocab-a3b3dbde|ubiquitous]]` and heading/file fallback links |
| `MetadataCache.getFirstLinkpathDest` | verify the generated link's destination file | Destination matched the captured source note before returning a link |

Live Step 3 scenarios covered:

- First ordinary paragraph with preference unset: native prompt shown; explicit
  allow appended one marker and returned an exact verified block link.
- Second ordinary paragraph after remembered allow: no prompt, one new marker,
  exact verified link. The allow value survived a real plugin reload.
- Paragraph already ending in `^existing-block`: reused without a prompt or an
  edit.
- List, blockquote, table, and fenced code selections with preference allow:
  no modal, no source edit, heading-level fallback plus explicit non-exact
  warning.
- Explicit deny: persisted; no source edit; heading fallback returned; a second
  ordinary selection in a no-heading note produced only a file-level fallback
  without another prompt.
- Closing the dialog with Escape: no source edit and no stored preference; the
  result was `BLOCK_ID_CONFIRMATION_DISMISSED`.
- Settings tab reset: actual button click saved the reset, showed a notice, and
  returned the display to "尚未选择".
- Closed source file: exact block link returned after the Vault atomic path.
- Source text changed after capture: `PARAGRAPH_CHANGED`, no marker inserted.

### Defect found and fixed during live verification

An initial version of paragraph relocation only compared the text before the
captured end offset. If text was appended inside the same paragraph after
capture, it could still accept the old range and place a marker in the middle
of the paragraph. The live test returned `LINK_TARGET_UNRESOLVED`. The relocation
check now requires the captured text to still be a complete paragraph under
the current Markdown boundaries. Regression tests cover same-line text and a
continuation line; the real runtime retest returned `PARAGRAPH_CHANGED` and made
no insertion. This defect affected only the isolated ignored test copy.

## Step 4 vocabulary storage APIs verified in the real runtime

The Markdown renderer, metadata codec, dedupe logic, path checks, and save
queue are tested without Obsidian. The actual vault adapter additionally used
these public APIs in the isolated Obsidian 1.15.1 instance:

| Public API | How Step 4 uses it | Observed on Obsidian 1.15.1 |
|---|---|---|
| `Vault.getAbstractFileByPath` and `TFile` / `TFolder` checks | distinguish missing path, file, and folder | Correctly detected the absent vocabulary folder before the first save and the created folder/file afterward |
| `Vault.createFolder` | create `WordHarvest` only on the first valid save | Returned success; actual folder appeared only after the valid save, not after an invalid one |
| `Vault.create` | create `Vocabulary.md` on the first valid save | Created the header plus first complete record; result reported `createdFile: true` |
| `Vault.read` | inspect live file contents for verification | Returned complete Markdown, including hidden metadata and visible fields |
| `Vault.process` | append with latest-content recheck | Duplicate left file bytes unchanged; distinct saves preserved the previous content as a prefix; concurrent calls lost no records |

Live Step 4 scenarios covered:

- Before a valid save, the vocabulary folder and file did not exist. An invalid
  empty field returned `INVALID_INPUT` and still created neither.
- First valid save created `WordHarvest/Vocabulary.md`, returned `entryNumber:
  1`, and wrote a clickable `[[source-a#^vocab-11111111|ubiquitous]]` heading,
  all result fields, source context/heading/time, and hidden metadata.
- Saving the same word/source/block again returned `duplicate` with the existing
  record ID; file bytes and marker count were unchanged.
- The same word in another article appended as entry 2 with its own link.
- Markdown/HTML-sensitive definitions were escaped in the visible file
  (`<script>` became `&lt;script&gt;`, brackets and Markdown markers were
  neutralized), and a `-->` sequence could not terminate the hidden comment.
- Four overlapping calls (one duplicate plus three distinct records) all
  returned in order; entries 4–6 were present, with no lost or duplicate record.
- Existing arbitrary Markdown notes were retained byte-for-byte as the prefix
  when a record was appended.
- Deliberately broken plugin metadata returned `CORRUPT_VOCABULARY_METADATA` and
  left the file byte-for-byte unchanged. The isolated test file was restored.
- In reading view Obsidian rendered the English words and source rows as
  `a.internal-link` anchors whose `data-href` values pointed to the original
  block IDs.
- After changing metadata encoding, the rebuilt plugin still recognized all
  legacy URL-safe records; a new entry was appended as entry 7 with a
  comment-safe standard Base64 token containing no hyphen or underscore.

Unit tests additionally cover serial queue ordering, a failing folder/file
create leaving no partial file, and a failing atomic update leaving an existing
file unchanged. The real Obsidian write path was tested on the project's
isolated test vault only.

## Step 5 settings, SecretStorage and provider boundary

The settings store, URL/path validation, key wrapper, mock provider and AI
protocol layer are covered by Node tests. The real Obsidian 1.15.1 instance
also verified:

- `app.secretStorage.getSecret` / `setSecret` exist and work. A dummy key was
  saved, reported only as a masked value, replaced (the stored value changed),
  and cleared (status became unconfigured). It remained available after a
  plugin reload. `data.json` contained only provider/model/base URL/paths/
  language/Auto Save/Block ID permission; neither the dummy key nor a key field
  appeared there.
- Settings opened in a separate Obsidian settings window with all fields and
  buttons rendered: Provider, Model, Base URL, password-type API Key field with
  save/replace and clear buttons, Vocabulary Folder/File, Default Language,
  Auto Save, Block ID preference reset and Save Settings.
- Updating settings persisted normalized values, retained the existing
  `blockIdPermission`, and changed the repository path immediately. A remote
  plain-HTTP Base URL was rejected with a Chinese message and left the old
  settings/path intact. Loopback HTTP was accepted for the local fake.
- Auto Save defaulted to off. The actual API Key was never echoed in full.

The real runtime in these tests made no request to DeepSeek or another external
provider. Request construction, response parsing, HTTP status mapping, timeouts
and the mock provider were verified with tests and injected transports.

## Step 6 query view and lifecycle

Public APIs used in Obsidian 1.15.1: `registerView`, `ItemView`, right-leaf
creation, `setViewState`, `revealLeaf`, `getLeavesOfType`,
`detachLeavesOfType`, and the existing `editor-menu` event.

The isolated runtime opened exactly one right-sidebar query view and reused it.
The menu included other core items plus **AI 查词**; clicking that item started
the same query path as the production provider resolution (a test-only mock
provider override was used for these lifecycle checks).

- Loading showed the selected word/context, disabled Save, enabled Cancel, and
  did not block editing: a note edit and undo completed while the promise was
  pending.
- Success showed a clear mock badge, all six explanation fields, Save and
  Cancel; there was no Edit button.
- Two immediate Save button clicks led to one write and one new vocabulary
  entry. Save then became disabled and the panel displayed the saved path and
  entry number.
- Cancel while loading discarded the result; the late response did not restore
  state or save. Cancel after success also discarded the result. Detaching the
  query leaf during loading reset state and the late response caused no write.
- A slow query A followed by a fast query B kept B's word/result after A
  arrived. Auto Save being disabled meant neither was written.
- Controller tests additionally cover Auto Save on/off, double-save races,
  invalid/missing provider output, errors, retries, duplicate responses and
  non-exact warnings.

During runtime automation, a synthetic menu object missing methods called by
unrelated core listeners caused console errors inside those listeners. Those
were isolated to the test harness, not the plugin; the plugin item was present
and invoking it worked.

## Step 7 end-to-end and the source-save integration defect

The E2E used a new ignored note (`e2e-runtime/article.md`) on Obsidian 1.15.1
and the project's real loopback mock server:
`http://127.0.0.1:8787/v1`. Settings selected `openai-compatible`, model
`mock-model`, folder `E2E Vocabulary`, and a dummy key in SecretStorage. The
in-memory mock provider override was cleared, so the request went through
`RemoteWordProvider` → Obsidian `requestUrl` → the local server. The server
bound to `127.0.0.1` only, accepted only the dummy key, and logged only the
method/path/model/word (never Authorization or prompts).

### Defect found and fixed

On the first E2E Save, the confirmation modal was shown in the separate settings
window and the article's Markdown view was not active. Approving correctly
appended a Block ID to the **editor buffer**, but `editor.transaction` did not
update the view's current-mode cached text. The original `waitForSubpath` timed
out, so the save safely returned `LINK_TARGET_UNRESOLVED`; no vocabulary file
was created. This was a real integration problem between the query/settings
windows and the Step 3 source-link code, exposed by the first full E2E.

The first attempted repair only called `MarkdownView.save()`; in this state
`getViewData()` returned the old text, so saving could revert the editor. That
attempt was rejected by the runtime test and not kept as the final solution.
The final fix in `SourceLinkService`:

1. after the existing editor transaction, verifies the editor contains the
   exact updated paragraph;
2. if `view.getViewData()` lags, synchronizes it with the verified editor text
   using the public `view.setViewData(updatedText, false)`;
3. verifies both the view and editor still contain the exact verified text;
4. awaits the public `view.save()` so the file is actually written and indexed
   before the original `waitForSubpath` link check.

No unrelated text is regenerated: the sync uses the already validated
`updatedSource`. The source was reset to the fixture, preference reset, plugin
rebuilt/reloaded, and the full first-save case was repeated. It returned
`saved`, persisted exactly one `^vocab-cd01a4c9` in the article, indexed that
Block ID in `metadataCache`, created `E2E Vocabulary/Vocabulary.md` with one
record, and produced the exact heading
`#### 1. [[article#^vocab-cd01a4c9|ubiquitous]]`.

### Final E2E checks after the fix

- The local HTTP service actually received the completion requests and
  returned a valid structured result. UI showed `openai-compatible · mock-model`
  and `isMock: false` (not the clearly labelled mock-provider override).
- First Save with the Block ID confirmation wrote the original note, index and
  vocabulary record as above. The record contains the local service values,
  provider/model, query time and hidden metadata.
- Repeating the same word/source/paragraph then Save returned `duplicate`; the
  file still had one metadata record marker (its link occurs twice as intended:
  heading and source row), and no modal or further write occurred.
- A separate ignored sample with the word `malformed` made the local service
  return non-JSON content. The UI showed **AI 返回的内容不是有效的 JSON 对象。**,
  code `INVALID_RESULT`, disabled Save, did not change the note and did not add
  a vocabulary record.
- The mock listener showed `127.0.0.1:8787`. The dummy key was absent from
  plugin `data.json`, both E2E notes and `E2E Vocabulary/Vocabulary.md`.
  Production source contained no `console.log/info/debug` calls.

Limit of verification: no live DeepSeek or third-party OpenAI-compatible API
was called because Phase 2 did not use a real key. The compatibility layer was
verified against the local HTTP fake, not those external services.

## WordHarvest identity rename verification

After the plugin was renamed, the manifest ID/name became `wordharvest` /
`WordHarvest`, and the package, lockfile, UI text, settings, SecretStorage IDs,
query view type, CSS prefixes, default folder/header, record ID prefix and
hidden metadata marker were updated consistently. The project folder was then
renamed to `wordharvest` as well; README and the isolated Obsidian profile path
were updated, and the repository was re-verified from its new absolute path.

The isolated test Vault's plugin directory was renamed from the old ID to
`test-vault/.obsidian/plugins/wordharvest/`, its `community-plugins.json` now
lists `wordharvest`, and its old test-only settings/records were removed because
this plugin was not released and used a new record marker. On a fresh launch of
Obsidian 1.15.1:

- `app.plugins.plugins["wordharvest"]` was the loaded plugin; the old ID was not
  present. Its manifest reported `id: "wordharvest"`, `name: "WordHarvest"` and
  the new author. The enabled list was `["wordharvest"]`.
- Settings defaulted to `vocabularyFolder: "WordHarvest"`, with repository path
  `WordHarvest/Vocabulary.md` and the Block ID preference unset.
- A dummy key in `wordharvest-deepseek-api-key` was readable through the new
  SecretStorage ID, the old ID contained no key, and clearing removed it.
- A mock-provider spelling query opened the `wordharvest-query` view with
  `wordharvest-*` CSS classes. Saving `resilient` created the new default
  `WordHarvest/Vocabulary.md`, headed `# WordHarvest`, with one
  `wordharvest-record:v1` hidden marker. Decoding that marker produced a
  `wordharvest-<16 hex>` record ID. No pre-rename folder was created.

The runtime-generated test vocabulary was removed again after verification.
The automated suite still reports 12 test files and 181 passing tests, and the
production build contains the new identity without the old plugin strings.

## Concise word-entry layout verification

The 2026-12-18 refinement changed the AI result contract and visible entry body.
Unit coverage now includes a shared presentation builder, exact Markdown body
lines, v1/v2 parse and duplicate planning. The real Obsidian 1.15.1 instance
also verified the following with the updated loopback HTTP mock:

- The right-sidebar panel rendered only the English word title and four grouped
  fields in order: 词性, 中文含义, 英文释义, 例句. The example field had one
  ordinary paragraph with the English sentence and one following block paragraph
  with the Chinese translation (`.wordharvest-example-translation`). The old
  selection/source/context/Provider badge nodes were absent.
- After Save, the new vocabulary file contained `wordharvest-record:v2`, the
  clickable word heading, and only the approved visible lines. The example line
  ended in two Markdown hard-break spaces and the translation occupied the next
  indented line; the reading view DOM rendered an actual `<br>` between them.
- The rendered heading anchor had
  `data-href="layout-runtime/article#^vocab-7b1cb3f1"`. A DOM click switched the
  workspace to `layout-runtime/article.md` at that block. `metadataCache` had
  the same block ID at source line 4, and the target paragraph was visible in
  the reading viewport after scroll settled. This was a real internal-link
  navigation check rather than only reading a saved string.
- Save created one v2 record; the repeated same-word Save returned duplicate
  with byte-identical file hash; Cancel left both file hashes unchanged. The
  legacy v1 sample in `E2E Vocabulary` had unchanged SHA-256 throughout.
- v2 hidden metadata decoded to exactly six keys: `schemaVersion`, `recordId`,
  `word`, `normalizedWord`, `sourcePath`, `anchor`; the anchor carried only
  `link`, `subpath`, `blockId`, `resolution`, `exact`, `locator`.

The window was restored via the desktop tool only to allow Obsidian's reading
view to render; it was not minimized/restored for automation assertions.
The runtime profile, dummy key, temporary settings and local mock service were
cleaned afterward. Human visual review is still requested (see the acceptance
record); automated DOM checks are not represented as a human aesthetic sign-off.

## Phase 4 release-candidate install check

On 2026-12-18 the final candidate ZIP (`wordharvest-0.1.0.zip`) was extracted
into a fresh `test-runtime/release-install-vault` with only the five package
files plus a smoke note and plugin enable list. A fresh isolated user-data
profile opened it in Obsidian **1.15.1**. Obsidian discovered and loaded the
`wordharvest` manifest and plugin. The removed `setMockProviderForTesting` hook
was `undefined`, confirming the release bundle was the cleaned build.

After temporary local settings selected the HTTP mock at 127.0.0.1:8788, a real
editor-menu query used the production `RemoteWordProvider` and Obsidian
`requestUrl`, returned a six-field result, and Save succeeded with one v2
record and a Block ID link to `release-smoke.md`. The temporary profile and
test dummy key were then removed and the mock service stopped. This check used
simulated model data only. A subsequent user-configured real DeepSeek check and
the user's later manual duplicate/Cancel verification are recorded in the
[V1 acceptance report](v1-acceptance-report.md). Details of the local mock check
and hashes are in [phase-4-acceptance.md](phase-4-acceptance.md).
