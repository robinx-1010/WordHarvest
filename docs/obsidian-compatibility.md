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
| `Plugin` | default export base class | Plugin object loaded by Obsidian from `ai-vocabulary-collector/main.js` |
| `Plugin.addSettingTab` | registers the placeholder settings tab | `app.setting.pluginTabs` contains the tab with the expected ID and name |
| `PluginSettingTab` | placeholder settings page; `display()` called by Obsidian | Heading and placeholder note rendered; tab reported as connected to the settings view |
| `App` | passed to the settings-tab constructor | `plugin.app` was the live Obsidian app object |
| `Notice` | shows the skeleton-loaded message | DOM notice contained `AI Vocabulary Collector 开发骨架已加载` after reload |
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
| `Vault.createFolder` | create `AI Vocabulary` only on the first valid save | Returned success; actual folder appeared only after the valid save, not after an invalid one |
| `Vault.create` | create `Vocabulary.md` on the first valid save | Created the header plus first complete record; result reported `createdFile: true` |
| `Vault.read` | inspect live file contents for verification | Returned complete Markdown, including hidden metadata and visible fields |
| `Vault.process` | append with latest-content recheck | Duplicate left file bytes unchanged; distinct saves preserved the previous content as a prefix; concurrent calls lost no records |

Live Step 4 scenarios covered:

- Before a valid save, the vocabulary folder and file did not exist. An invalid
  empty field returned `INVALID_INPUT` and still created neither.
- First valid save created `AI Vocabulary/Vocabulary.md`, returned `entryNumber:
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
