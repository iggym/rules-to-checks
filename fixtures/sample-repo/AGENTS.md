# Repository guide

These instructions tell coding agents how this repo is built.

## Architecture

- `src/ui` must not import from `src/server`. UI code reaches the server through `src/api`.
- `src/billing` must not import from `src/ui`. Billing is a headless module.
- Never import from `src/legacy`. That tree is frozen so agents do not copy it.
  - This includes `src/legacy/oldApi.ts`.

## APIs

- Do not call `legacyFetch`. Use `fetchJson` from `src/net`.
- Do not call `eval`. Dynamic evaluation is banned in this repository.
- Delete the legacy `OldClient` API. New code constructs `Client` from `src/client`.

## Types

- Never use the TypeScript `any` type. Model state so illegal values are unrepresentable.

## Tests

- Behavior changes need an integration test that exercises the public API, not a unit test of a private helper.

## Runtime

- Enforce the `amount` invariant at runtime: throw if `amount` is negative before persisting an order.
- Record an OpenTelemetry trace when order checkout exceeds the latency budget in production.

## Judgment

- When a change touches user-facing copy, prefer the wording a support agent would say out loud. Tone is not something a type or a lint rule can score.
- During code review, flag a module that has collapsed into a shallow wrapper and suggest a deeper boundary. That call needs judgment.

## Notes

Examples in fences are not rules:

```
Do not call `ignoredExample`.
```
