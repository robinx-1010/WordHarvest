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

This record covers the Step 1 skeleton only. Later APIs must be checked again
when they are introduced.
