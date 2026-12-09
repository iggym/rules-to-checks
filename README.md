# rules-to-checks

Turn agent instruction files into deterministic checks, and eval the rest.

The short command is `rtc`. `rules-to-checks` is the same binary.

Agent output gets more predictable when decisions move out of prompts and into checks the repo runs itself: types, lint, import boundaries, deleted legacy APIs, tests, and runtime assertions. The idea is from [Lauren Tan's note on software factories](https://x.com/poteto/status/2130046873268334977). Only the small set of rules that really need judgment should stay as prompts, and those should be evaluated to prove they help.

`rtc` reads a repository's agent instructions, labels each rule with the most deterministic layer that could enforce it, emits real checks (with a failing example) for the ones it can mechanize, scaffolds a with/without eval for the rest, and reports how much of the prompt is now redundant.

## Install

Node 20 or newer.

```sh
npm install
npm run build
```

`npm test` builds and runs the tests. After a build, the local binaries are `npx rtc` and `npx rules-to-checks`.

## Usage

```text
rtc scan [target] [--out dir]
rtc classify [target] [--out dir] [--offline]
rtc generate [target] [--out dir] [--offline]
rtc eval [target] [--out dir] [--offline]
rtc report [target] [--out dir] [--offline] [--json]
rtc run [target] [--out dir] [--offline] [--json]
```

`target` defaults to the current directory. `--out` defaults to `<target>/.rules-to-checks`. `run` is the whole pipeline: scan, classify, generate, eval, report.

| Command | What it does |
| --- | --- |
| `scan` | Finds `AGENTS.md`, `CLAUDE.md`, `.cursorrules`, `.cursor/rules/**`, `.github/copilot-instructions.md`, and `skills/**/SKILL.md`. Splits each file into rules (top-level bullets, plus normative paragraphs). Nested bullets stay with the parent. Fenced code is ignored. |
| `classify` | Labels each rule with the strongest layer that could enforce it, plus a one-sentence reason and a confidence from 0 to 1. |
| `generate` | Writes checks for rules a tool can enforce, each with a failing example, then runs the examples to prove the check fires. |
| `eval` | Writes a with/without task list and a runner for judgment-only rules. |
| `report` | Prints the share enforced by code versus by prompt, which prompt rules are now redundant, and next steps. Markdown on stdout, plus `report.md` and `report.json`. |

### Classify without a key

With no API key, or with `--offline`, classification is a built-in heuristic. It does not call the network.

To use a model, set an OpenAI-compatible endpoint:

| Variable | Fallback | Default |
| --- | --- | --- |
| `RTC_LLM_API_KEY` | `OPENAI_API_KEY` | none (heuristic) |
| `RTC_LLM_BASE_URL` | `OPENAI_BASE_URL` | `https://api.openai.com/v1` |
| `RTC_LLM_MODEL` | `OPENAI_MODEL` | `gpt-4o-mini` |

The provider is a small interface (`ClassifierProvider` in `src/classify.ts`). Pass your own to `classifyRules` if you do not want the HTTP client. If the model request fails, or a row comes back with an unknown layer, that rule falls back to the heuristic.

Layers, from most deterministic to least:

| Layer | What belongs here | What this prototype emits |
| --- | --- | --- |
| `codebase-shape` | Types, deleting a legacy API, codemod renames | ESLint ban on `any` (`TSAnyKeyword`), custom rule that flags a deleted or renamed identifier |
| `static-analysis` | Lint, banned APIs, import boundaries | `no-restricted-imports`, `no-restricted-syntax`, and a dependency-cruiser config (`from.path` / `to.path`) |
| `tests` | Integration, end-to-end, or snapshot tests | `require-test-file.mjs`, which fails when no test filename matches |
| `runtime` | Assertions and invariants | A small module that throws, plus an example that passes a negative value |
| `judgment` | Tone, naming taste, review calls | No check. An eval task instead |

The extractor looks for concrete wording: `` `src/ui` must not import from `src/server` ``, `` never import from `src/legacy` ``, `` do not call `legacyFetch` ``, `` delete the legacy `OldClient` ``, `` never use the TypeScript `any` type ``, `` throw if `amount` is negative ``, `need an integration test`. A rule that is clearly runtime or static but does not match one of those patterns is reported as deterministic and not yet mechanized, instead of getting a fake check.

## Example

```sh
npx rtc run fixtures/sample-repo --offline
```

The fixture is a small TypeScript repo with `AGENTS.md`, `CLAUDE.md`, `.cursorrules`, a Cursor rule, Copilot instructions, and a skill. This is the report (the command also prints a per-rule appendix after Next steps):

```markdown
# rules-to-checks report

Agent instructions work better when the codebase enforces them. This run separates rules a tool can decide from rules that still need judgment.

Target: `fixtures/sample-repo`
Instruction files: 6
Rules: 18
Classifier: heuristic

- Offline mode. Used the heuristic classifier.

## Share

**72.2%** of rules have a generated check. **22.2%** stay prompts. **5.6%** look deterministic, but this prototype did not emit a check.

| | Rules | Share |
| --- | ---: | ---: |
| Enforced by a generated check | 13 | 72.2% |
| Still a prompt (judgment only) | 4 | 22.2% |
| Deterministic, but no check emitted yet | 1 | 5.6% |
| **Total** | **18** | |

Once a check exists, the instruction-file copy is redundant: the repo enforces the rule whether or not the agent remembers it.

## By layer

Layers are ordered from most deterministic to least. A rule is labeled with the strongest mechanism that could enforce it.

| Layer | Rules | Share | Enforced |
| --- | ---: | ---: | ---: |
| codebase-shape | 2 | 11.1% | 2 |
| static-analysis | 9 | 50.0% | 9 |
| tests | 1 | 5.6% | 1 |
| runtime | 2 | 11.1% | 1 |
| judgment | 4 | 22.2% | 0 |

## Redundant in the prompt

These rules now have a deterministic check. Delete them from the instruction file when you adopt the check.

| Rule | File | Check |
| --- | --- | --- |
| `r-38f0a000` | .cursor/rules/boundaries.mdc:8 | import boundary src/workers → src/db |
| `r-badb7bf1` | .cursorrules:1 | ban package left-pad |
| `r-6fbd4cd4` | .github/copilot-instructions.md:3 | ban call execSync |
| `r-ba327885` | AGENTS.md:7 | import boundary src/ui → src/server |
| `r-654858cd` | AGENTS.md:8 | import boundary src/billing → src/ui |
| `r-f1dc9a94` | AGENTS.md:9 | ban import src/legacy |
| `r-bceaa375` | AGENTS.md:14 | ban call legacyFetch |
| `r-91c37e1b` | AGENTS.md:15 | ban call eval |
| `r-8eed6ab4` | AGENTS.md:16 | ban identifier OldClient |
| `r-ddbfce25` | AGENTS.md:20 | ban any |
| `r-c517ecd8` | AGENTS.md:24 | require an integration test |
| `r-4648d6d5` | AGENTS.md:28 | runtime assert amount >= 0 |
| `r-72df9abe` | CLAUDE.md:3 | ban call console.log |

## Judgment rules to eval

No type, lint rule, test, or runtime assertion can decide these. They stay prompts, and the eval scaffold runs the same task with and without the rule.

| Rule | File | Text |
| --- | --- | --- |
| `r-7c1ed18a` | AGENTS.md:33 | When a change touches user-facing copy, prefer the wording a support agent would say ou… |
| `r-de2d9ff4` | AGENTS.md:34 | During code review, flag a module that has collapsed into a shallow wrapper and suggest… |
| `r-48877c96` | skills/review/SKILL.md:10 | Explain the tradeoff in a short paragraph before changing a public API. The explanation… |
| `r-e02ee288` | skills/review/SKILL.md:14 | Choose the name a reader of the call site would expect. Naming taste stays a prompt; no… |

## Not mechanized yet

| Rule | Layer | Text |
| --- | --- | --- |
| `r-dd700dce` | runtime | Record an OpenTelemetry trace when order checkout exceeds the latency budget in product… |

## Check proof

13/13 failing examples were rejected. Clean sample: passed.

## Next steps

1. Delete 13 redundant rules from .cursor/rules/boundaries.mdc, .cursorrules, .github/copilot-instructions.md, AGENTS.md, CLAUDE.md. A check now enforces each one, so the prompt copy only spends tokens.
2. Add the generated ESLint config to CI: npx eslint -c .rules-to-checks/checks/eslint.config.mjs src
3. Run dependency-cruiser with .rules-to-checks/checks/dependency-cruiser.config.json, or keep the built-in check, which evaluates from.path and to.path.
4. Call the generated assertions in .rules-to-checks/checks/runtime from the real code path they describe.
5. Run .rules-to-checks/checks/require-test-file.mjs in CI so a missing integration test fails the build.
6. Hand-write checks for 1 deterministic rule this prototype did not mechanize: r-dd700dce (runtime).
7. Eval 4 judgment-only rules. Set RTC_HARNESS_COMMAND and run: node .rules-to-checks/evals/runner.mjs
8. Re-run without --offline and with RTC_LLM_API_KEY or OPENAI_API_KEY so a model can second-guess ambiguous rules. RTC_LLM_BASE_URL and RTC_LLM_MODEL select an OpenAI-compatible endpoint.
```

`--json` prints the same data as JSON. `report.json` also includes a `generatedAt` timestamp.

### Generated files

```text
.rules-to-checks/
  rules.json
  classifications.json
  report.md
  report.json
  checks/
    eslint.config.mjs          # flat config: restricted imports, syntax, custom rules
    eslint.rules.json
    rules/*.cjs                # custom rules (CommonJS so they load in an ESM repo)
    dependency-cruiser.config.json
    runtime/*.mjs
    require-test-file.mjs
    examples/**                # one failing example per check
    clean.ts                   # a file the ESLint config must accept
  evals/
    tasks.json
    runner.mjs
```

The ESLint config imports `@typescript-eslint/parser`. This package depends on `eslint`, `typescript`, and that parser, so `rtc` can prove the examples fail without a separate install. A repo that adopts the config needs those three packages on its own.

Import boundaries are written as a [dependency-cruiser](https://github.com/sverweij/dependency-cruiser) config. The prototype evaluates `forbidden[].from.path` and `to.path` itself, and the same file can be passed to `dependency-cruiser -c`.

## Evals

Judgment rules become tasks in `evals/tasks.json`. The task text is the same in both arms. The rule text is sent only as `instructions` on the `with` arm.

```sh
export RTC_HARNESS_COMMAND="node ./harness.mjs"
node .rules-to-checks/evals/runner.mjs
```

The harness reads one JSON object from stdin and writes one JSON object to stdout:

```text
stdin:  { "arm": "with", "ruleId": "r-…", "task": "…", "instructions": "…", "rubric": ["…"] }
stdout: { "output": "…" }
```

`instructions` is `""` on the `without` arm. An optional `RTC_COMPARATOR_COMMAND` reads both outputs and writes `{ "winner": "with" | "without" | "tie", "notes": "…" }`. With no harness command, the runner prints the task count and exits 0. Results land in `evals/results.json`.

## Another ecosystem

JavaScript and TypeScript are implemented. Anything else is an `Ecosystem` passed to `generateChecks`:

```ts
interface Ecosystem {
  id: string;
  detect(targetRoot: string): boolean;
  enforce(rule: Rule, classification: Classification): Check | null;
}
```

`detect` should be true only when the repo uses that stack. `enforce` returns a check or `null` when this stack cannot express the rule. If no registered ecosystem matches, the tool assumes JavaScript and says so in the report.

## Development

```sh
npm test
```

That compiles TypeScript and runs the suite in `test/`, including an end-to-end `rtc run` on `fixtures/sample-repo`.
