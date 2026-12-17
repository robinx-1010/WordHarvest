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

This record covers the Step 1 skeleton and the Step 2 read-only selection
capture. Later APIs must be checked again when they are introduced.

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
