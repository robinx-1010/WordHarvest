# AI Vocabulary Collector

An Obsidian community plugin under development. The current Phase 2 milestone
is Step 4: the plugin has a selection-context capture layer for one English
word, source-link preparation with Block ID reuse and authorization, and safe
Markdown vocabulary storage with deduplication. It does not add a working query
command, call AI models, or show a Save button yet.

The selection layer recognizes one English word (including contractions and
hyphenated words), removes only surrounding punctuation, and records the file
identity, raw and word ranges, nearest heading, paragraph, and adjacent
sentences. Phrase/sentence, empty, multiple, unsupported, missing-file, and
selection-mismatch cases return explicit issue codes and Chinese messages.

The anchor layer reuses an existing Block ID on an ordinary paragraph. If there
is none, it asks once with an Obsidian confirmation dialog whether one small
`vocab-<8 hex>` marker may be appended to that paragraph. The explicit choice is
remembered per vault and can be reset from the plugin's settings tab. A "no"
and a dismissed dialog never edit the source. Lists, quotes, tables, headings,
code blocks, and other non-ordinary blocks are never auto-edited; the result
falls back to a verified heading or file-level link with an explicit warning.

Source edits are only applied after re-validating the paragraph. Unrelated
offset shifts are handled by a unique paragraph match; changed or ambiguous
paragraphs stop without editing. The generated internal link is verified with
Obsidian's metadata cache before it is returned.

## Vocabulary storage

The default destination is `AI Vocabulary/Vocabulary.md`. Nothing is created by
loading the plugin or by an invalid save. The first valid save creates the
folder and file; later saves append to the same file. Existing content not
written by this plugin is preserved byte-for-byte.

Each readable entry starts with a clickable English-word link, contains the
part of speech, Chinese meaning, contextual meaning, explanation, English
example and Chinese translation, and records the source context, heading,
source link, and query time. A hidden, comment-safe metadata marker stores the
stable record ID and fields needed for future editing and deletion.

Deduplication uses normalized English + source vault path + paragraph locator.
Precise block links use their Block ID and remain stable across unrelated source
edits. Heading/file fallback entries are explicitly non-exact and use their
captured position only as a best-effort locator.

Saves in one plugin instance are serialized. The duplicate check runs again on
the latest file content inside Obsidian's atomic `Vault.process` callback. A
duplicate returns the existing record ID without changing the file. Corrupt
plugin metadata stops the save without deleting or rewriting any bytes. A write
failure returns an error and never leaves a partial vocabulary entry.

## Development target

- Desktop Obsidian, with installed runtime compatibility checked against 1.15.1.
- Plugin manifest baseline: `minAppVersion` 1.11.4; the SDK typings are 1.16.0
  and are checked against the older installed runtime before use. See
  [Obsidian runtime compatibility](docs/obsidian-compatibility.md).
- Node.js and all development tools are project-local prerequisites; the
  installed system Node.js/npm are used only for development.

## Commands

Run these from the project root in PowerShell:

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run verify
```

`npm.cmd run build` writes the installable `main.js` for the current skeleton.
Generated output, dependencies, and isolated test runtime state are ignored by
Git. No API key is needed for this milestone.

## Test vault

`test-vault/` is an isolated sample vault for development. It must never be
pointed at personal notes or a real Obsidian vault.
