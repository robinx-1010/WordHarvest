# AI Vocabulary Collector

An Obsidian community plugin under development. The current Phase 2 milestone
is the Step 1 project skeleton: it contains only a minimal plugin entry point
and an empty placeholder settings tab. It does not query AI models, read notes,
modify notes, or write a vocabulary file yet.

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
