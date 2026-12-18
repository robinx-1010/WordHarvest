# WordHarvest V2 planning notes

Status: **planning input only — not approved for implementation, no V2 code has
been written.** V1.0.0 stays frozen; V2 must not silently modify V1 source.

## Inputs

- V1 [acceptance report](v1-acceptance-report.md) and its four observed limits.
- Deferred [Phase 3 plan](phase-3-plan.md): phrase/sentence templates, Edit,
  standalone vocabulary manager, reading-mode mapping, stronger anchors,
  minimal settings completion.
- V1's confirmed strengths to preserve: single-word query panel, compact
  five-item saved layout, Save/Cancel safety, v1/v2 compatibility, SecretStorage
  handling, atomic Markdown updates and dedupe semantics.

## Priority 1 — Fix actual V1 locating limitations

These directly address defects/limitations observed in the real API test:

1. **Exact location for selections without a Block ID.**
   - Heading/file fallback currently can stop at a heading rather than the
     original paragraph. V2 should design a reliable, honestly labelled locator
     (for example explicit block-target acquisition plus recovery metadata).
   - Do not claim exact navigation when only a fallback is available; show the
     warning and let the user decide.
2. **Safe first-use Block ID authorization for numbered list items.**
   - V1 intentionally only edits ordinary paragraphs; numbered lists never
     prompt and become heading fallbacks. V2 should first design a list-item-safe
     insertion that preserves numbering, indentation, subitems and Markdown
     structure, with explicit user consent and no silent edits.
   - If list editing cannot be proven safe, keep a clear warning and fallback;
     do not turn on automatic edits just to make tests green.
3. **Anchor resilience after source edits.**
   - Add a versioned hidden locator/fingerprint so a removed/moved Block ID can
     be checked against nearby paragraph text.
   - Only locate when the match is unique and above a defined confidence
     threshold; ambiguous/duplicate paragraphs must report failure instead of
     jumping to a wrong one.
   - Do not silently rewrite source notes or repair links without an explicit
     user action.
4. **Highlight all repeated occurrences after click.**
   - Add optional temporary highlighting of all matching word occurrences in the
     source note, scoped to the opened note and cleared when leaving. This must
     not modify the source file, and must state clearly when highlighting was not
     possible.

All locator/storage changes must preserve reading of `v1`/`v2` entries and never
delete or auto-migrate old records. New metadata needs an explicit new schema
version and byte-preserving updates. These are candidate objectives pending a
written V2 design and user approval.

## Priority 2 — Complete V1 real-API verification gaps

The real DeepSeek smoke test covered query, five-field display, Save, opening
the source and key clearing. It did not separately exercise duplicate prevention
or Cancel against the real API. Before any V2 release:

- repeat one duplicate attempt and one Cancel under a user-configured real key,
  recording actual outcomes without exposing the key;
- confirm source and vocabulary files remain unchanged after Cancel/duplicate;
- keep automated and mock evidence separate from real-provider evidence.

This is verification work, not a new feature.

## Priority 3 — Deferred Phase 3 feature candidates

The retained Phase 3 plan remains the source for scope if these are approved:

- phrase and complete-sentence templates;
- Edit before Save;
- standalone vocabulary manager (read/search/context/edit/delete);
- reading-mode selection mapping with public APIs and explicit confidence;
- minimal settings required by those behaviors.

They are **not** in V1 and should not be added unless V2 scope is separately
approved. Design decisions still pending include template field lists, metadata
version strategy, legacy v1 manager behavior and reading-mode fallback UX.

## Guardrails

- Reuse existing tested single-word behavior; do not regress its five-item
  layout, Save/Cancel, dedupe or SecretStorage security.
- Use local mock tests first. Real API tests are user-configured,
  minimal-count and never print or commit a key.
- Preserve `v1`/`v2` record readability and atomic Markdown behavior.
- No additional provider, streaming, mobile, retry framework, cloud sync or
  unrelated feature is approved by this document.
- Every V2 change needs its own acceptance criteria, tests and user approval.
- No V2 implementation starts from this planning note alone.
