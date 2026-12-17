# AI Vocabulary Collector

An Obsidian community plugin under development. The current Phase 2 milestone
is Step 2: the plugin has a minimal entry point, a placeholder settings tab,
and a read-only selection-context capture layer for one English word. It does
not add a working query command yet, query AI models, modify notes, or write a
vocabulary file.

The selection layer recognizes one English word (including contractions and
hyphenated words), removes only surrounding punctuation, and records the file
identity, raw and word ranges, nearest heading, paragraph, and adjacent
sentences. Phrase/sentence, empty, multiple, unsupported, missing-file, and
selection-mismatch cases return explicit issue codes and Chinese messages.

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
