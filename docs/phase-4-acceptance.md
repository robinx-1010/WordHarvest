# Phase 4 acceptance record — testing and packaging

Date: 2026-12-18 (Asia/Shanghai). Baseline: WordHarvest `0.1.0` at commit
`13abe73`. Phase 3 is retained as an unstarted plan in
[phase-3-plan.md](phase-3-plan.md) and is skipped for this release candidate.
No Phase 3 features, new AI providers, or real API calls were added here.

## Status

Automated tests, release boundary cleanup, security checks, local runtime
verification and candidate packaging were completed in this Phase 4 record. The
user subsequently completed a real DeepSeek query/smoke test; final status,
limitations, security cleanup and the V1.0.0 artifact are recorded in the
[V1 acceptance report](v1-acceptance-report.md). The `0.1.0` artifact below was
the pre-freeze candidate and is superseded by the final V1 package.

The package was a local release candidate, not an uploaded GitHub release or
Obsidian community-directory submission.

## Phase 4 work performed

### Production/test boundary

The earlier test-only `setMockProviderForTesting` method was removed from the
production entry point. `MockWordProvider` moved from `src/ai/` to
`tests/helpers/mock-provider.ts`; it is still used by automated tests and the
local HTTP mock service remains under `tests/`. The production `main.js` was
rebuilt and checked for absence of MockWordProvider, the removed test hook,
`mock-local-key`, `local-mock`, dummy test keys, the local mock server name, and
test-vault paths.

### Automated verification

`npm.cmd run verify` / `npm.cmd run release` passed with:

- TypeScript type checking: passed
- **14 test files, 190 tests passed**
- esbuild production build: passed

The new [release-boundary.test.ts](../tests/release-boundary.test.ts) locks in
the separation between production source and test mocks. Existing coverage for
selection, anchors, settings/SecretStorage, AI protocol/errors, Markdown
storage, dedupe/atomicity, query controller and presentation remains green.

### Installable candidate artifacts

`npm.cmd run release` runs verification and
[scripts/package-release.mjs](../scripts/package-release.mjs). The script checks
manifest/package/versions consistency, production bundle boundaries and the
expected package contents; it then creates and verifies the ZIP.

Local ignored output (not committed, not uploaded):

- `release/wordharvest-0.1.0.zip`
- ZIP size: 29,265 bytes
- ZIP SHA-256: `f0a85088e7e96565276b4d66e263ff5251aabd765b5f0ee0b6253a5a2dd8b0c2`
- `release/wordharvest-0.1.0.zip.sha256`
- `release/wordharvest-0.1.0/SHA256SUMS.txt`
- unpacked folder `release/wordharvest-0.1.0/wordharvest/`

The package contains exactly: `main.js`, `manifest.json`, `styles.css`,
`README.md`, `INSTALL.md`. It contains no source, tests, test Vault, runtime
profile, dependencies, plugin `data.json` or local mock server. `INSTALL.md`
is the end-user installation, settings, privacy, backup and uninstall guide.

### Clean-install runtime verification

A fresh vault (`test-runtime/release-install-vault`, ignored) was created from
the release ZIP with only those five plugin files plus a test note and enable
list. A fresh isolated Obsidian 1.15.1 user-data profile loaded it:

- Obsidian discovered and loaded `wordharvest`; `setMockProviderForTesting` was
  `undefined` in the release build.
- Defaults were DeepSeek / `deepseek-flash`, vocabulary folder `WordHarvest`,
  `Vocabulary.md`, `zh-CN`, Auto Save off, with no pre-existing key.
- With a temporary local mock configuration on `http://127.0.0.1:8788/v1`, the
  official right-click menu path performed a real HTTP query through
  `requestUrl` (`provider: openai-compatible`, `model: mock-model`,
  `isMock: false`) and Save succeeded with one v2 entry and exact Block ID link.
- `data.json` contained no API key property/value. The dummy key and isolated
  profile were removed afterward and the 8788 mock service was stopped. No real
  external service was called by this check.

This proves installation from the packaged files, not a live external provider
test; the subsequently completed user real-API check is summarized below.

## Security audit

- Release script scans every packaged text file for private-key blocks and
  secret-like `sk-…` values; none were found.
- Production `main.js` contains none of the test/mock markers listed above.
- Tracked source contains only explicitly fake test strings in
  `tests/ai-protocol.test.ts`, `tests/settings-secrets.test.ts` and
  `tests/release-boundary.test.ts`; they are not packaged.
- Local plugin `data.json` files checked in the test Vault and release-install
  Vault have no `apiKey`-like property or dummy key value; keys belong in
  SecretStorage. The real-API Vault's later `data.json` likewise contains no key
  field (see the V1 acceptance report).
- Tests, test Vault, `test-runtime`, node_modules, `.env` patterns and logs are
  ignored by Git. No real credential was entered by the agent or written into
  tracked files.

This is a repository/artifact audit, not a guarantee that a user's own
Obsidian profile, OS backups, cloud sync or third-party provider cannot expose
data outside this project. `INSTALL.md` states that limitation and the context
data sent on a real request.

## User-performed real API verification (completed after this record)

The user opened the isolated `test-runtime/real-api-vault/` and configured the
DeepSeek official API with model `deepseek-flash`. A real query produced the
five-field `ubiquitous` result shown in the actual query panel and saved three
`v2` entries (`Obsidian`, `WordHarvest`, `ubiquitous`) to
`WordHarvest Real API Check/Vocabulary.md`. All three links were
`heading-fallback` (not exact paragraph links); the source note received no
Block ID. The user reported opening the original note but sometimes only
reaching its title, and no Block ID authorization was triggered from numbered
list selections. The user later manually verified in an independently installed
V1.0.0, through the actual Obsidian interface, that saving an existing word
again does not add a duplicate entry and that Cancel does not save the current
query result. These two are user manual results; no new automated log or
screenshot was added for them.

The real-test `main.js` hash equals the final V1 production bundle. The test
API key was found still present in SecretStorage during the final check, then
cleared through its WordHarvest settings control; the UI changed to
unconfigured and no key was found in audited files. See the
[V1 acceptance report](v1-acceptance-report.md) for itemized statuses, evidence
and remaining limitations.

## Remaining limits

- Real DeepSeek query/display/Save/source-opening, Key handling, duplicate
  prevention and Cancel were verified by the user; duplicate prevention and
  Cancel were manual checks in the independently installed V1.0.0. Exact
  paragraph positioning failed for list-derived heading fallbacks and remains
  a known V1 limitation.
- Phase 3 features are not in this release: phrase/sentence templates, Edit,
  vocabulary manager, reading-mode mapping, richer anchor recovery and related
  settings remain in the deferred plan.
- Old `v1` vocabulary entries remain readable/deduplicable with their old visible
  layout; no automatic migration into newer schema is part of this release.
- The package was exercised on Windows Obsidian 1.15.1. `minAppVersion 1.11.4`
  is declared by manifest but not exhaustively runtime-tested; mobile is out of
  scope and `isDesktopOnly` is true.
- Local mock provider and the mock HTTP server are development/test-only and are
  not part of the release ZIP.
