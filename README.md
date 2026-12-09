# rules-to-checks

**Turn agent rules into checks the repository can fail.**

The command is `rtc`. `rules-to-checks` is the same binary.

Agent instruction files rot. They spend tokens on every turn, and nothing proves an agent followed them. The fix is to push decisions out of prompts and into checks the codebase runs itself: types, lint, import boundaries, deleted APIs, tests, and runtime assertions. Only the residue that truly needs judgment stays a prompt, and that residue should be evaluated. That is the argument in [Lauren Tan's note on software factories](https://x.com/poteto/status/2130046873268334977). This tool does the mechanical half: read the instructions, sort each rule onto that ladder, emit a check when it can, and scaffold an eval when it cannot.

## Quickstart

Node 20 or newer.

```sh
npm install
npm run build
npx rtc run fixtures/sample-repo --out .rules-to-checks --offline
```

`npm test` builds and runs the suite. After the build, `npx rtc` and `npx rules-to-checks` both work in this repo.

## Pipeline

```mermaid
flowchart TD
  files["AGENTS.md, CLAUDE.md, Cursor rules, Copilot instructions, skills"] --> scan
  scan["scan: split files into rules"] --> classify
  classify["classify: most deterministic layer, reason, confidence"]
  classify --> gen["generate: checks and a failing example for each"]
  classify --> ev["eval: with/without tasks for judgment rules"]
  gen --> prove["run the examples and record what fired"]
  prove --> report
  ev --> report["report: code vs prompt, redundant rules, next steps"]
```

`run` is those five steps. Each step is also its own command and writes JSON under `--out` (default `<target>/.rules-to-checks`).

## The ladder

A rule is labeled with the earliest layer that could decide it. Ties break toward the top.

| Layer | The repo can enforce it by | What `rtc` emits today |
| --- | --- | --- |
| `codebase-shape` | Making the wrong thing unrepresentable, or deleting it | Ban on `any`. Custom rule for a deleted or renamed identifier. Forbidden toolchain files (`package.json`, `node_modules`, …). A single-file layout. |
| `static-analysis` | Lint, banned APIs, import boundaries | `no-restricted-imports`, `no-restricted-syntax`, custom rules, and a dependency-cruiser config (`from.path` / `to.path`). |
| `tests` | An example of the behavior | A script that fails when an integration, e2e, or snapshot test file is missing, or when a `node scripts/….mjs` command named in the rule is missing. |
| `runtime` | An assertion while the program runs | A module that throws when a named value is negative, plus an example that passes `-1`. |
| `judgment` | Nothing above | No check. A with/without eval task. |

Anything that lands above `judgment` but matches no emitter is listed as **not mechanized**. It is not quietly filed as a prompt.

## Example

This is `npx rtc run fixtures/sample-repo --out .rules-to-checks --offline` through Next steps. The command also prints one section per rule (layer, confidence, whether the check fired, and the reason).

The fixture has six instruction files and 18 rules. **72.2%** get a check, **22.2%** stay prompts, **5.6%** are deterministic and not yet mechanized. All 13 failing examples were rejected, and a clean sample was not.

<details>
<summary>Report</summary>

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

</details>

### A private worker repo

`rtc run --offline` against a private zero-build Cloudflare Worker repo found one instruction file, `AGENTS.md`, and no Cursor rules, Copilot instructions, Claude file, or skills. Sixteen rules.

| | Rules | Share |
| --- | ---: | ---: |
| Enforced by a generated check | 4 | 25.0% |
| Still a prompt | 7 | 43.8% |
| Deterministic, no check emitted | 5 | 31.3% |

The four checks are: forbid `package.json` / the lockfile / `node_modules`, allow only `public/index.html`, ban one scoped package named in the rule, and require `scripts/verify.mjs`. Run on that tree:

- The toolchain files are absent, so the forbid check passes. The verify script is present, so the require check passes.
- ESLint, using the generated config, reports no problems on the worker and the plain `.js` scripts. `public/index.html` is ignored: the config does not match HTML, so script inside the page is not linted.
- The single-file check fails. `public/` also contains other HTML pages, so the rule and the tree disagree.

No API key was available, so there is no model pass on that repo. The heuristic is what produced the table. Seven rules (storage policy, webhook verification, and similar) stayed low-confidence judgment. Five were classified and not mechanized, including a CPU budget and a cache lifetime.

## Commands

```text
rtc scan      [target] [--out dir]
rtc classify  [target] [--out dir] [--offline]
rtc generate  [target] [--out dir] [--offline]
rtc eval      [target] [--out dir] [--offline]
rtc report    [target] [--out dir] [--offline] [--json]
rtc run       [target] [--out dir] [--offline] [--json]
```

`target` defaults to the current directory. `--out` defaults to `<target>/.rules-to-checks`. `-h` prints the same summary.

| Flag | Effect |
| --- | --- |
| `--out <dir>` | Where rules, checks, evals, and the report are written. |
| `--offline` | Never call a model, even if a key is set. |
| `--json` | `report` and `run` print the report JSON to stdout instead of markdown. |
| `-h`, `--help` | Usage. Exit 0. No command exits 1 and prints usage. |

`scan` reads `AGENTS.md`, `CLAUDE.md`, `.cursorrules`, `.cursor/rules/**`, `.github/copilot-instructions.md`, and `skills/**/SKILL.md`. Top-level bullets are rules. An indented bullet stays on its parent. A paragraph is a rule when it is normative (`must`, `never`, `do not`, …) or starts with `run`, `verify`, `keep`, `protect`, `cache`, or `store`. A fenced `node`, `npm`, `npx`, `pnpm`, or `yarn` command directly under that paragraph is part of the rule. Other fences are ignored. Walks skip `node_modules`, `.git`, `dist`, `coverage`, `build`, `.next`, `.turbo`, and `.rules-to-checks`.

## Configuration

No config file. The model client is OpenAI-compatible HTTP.

| Variable | Fallback | Default |
| --- | --- | --- |
| `RTC_LLM_API_KEY` | `OPENAI_API_KEY` | unset, so the heuristic runs |
| `RTC_LLM_BASE_URL` | `OPENAI_BASE_URL` | `https://api.openai.com/v1` |
| `RTC_LLM_MODEL` | `OPENAI_MODEL` | `gpt-4o-mini` |

`--offline`, or a missing key, uses the built-in heuristic and does not open a socket. A failed request, or a row with an unknown layer, falls back to the heuristic for the rules it could not use. The report says which classifier ran.

To plug in another client, pass a `ClassifierProvider` to `classifyRules`:

```ts
interface ClassifierProvider {
  readonly id: string;
  readonly model: string | null;
  classify(rules: Rule[]): Promise<ProviderHit[]>;
}
```

The eval runner is separate. It shells out to commands you set:

| Variable | Stdin | Stdout |
| --- | --- | --- |
| `RTC_HARNESS_COMMAND` | `{ "arm": "with" \| "without", "ruleId", "task", "instructions", "rubric" }` | `{ "output": "..." }` |
| `RTC_COMPARATOR_COMMAND` | `{ "ruleId", "task", "rubric", "withOutput", "withoutOutput" }` | `{ "winner": "with" \| "without" \| "tie", "notes" }` |

`instructions` is the rule text on the `with` arm and `""` on the `without` arm. With no harness command, the runner prints the task count and exits 0.

## Extending it

**Another language.** `generateChecks` takes an `ecosystems` list. The built-in one is JavaScript and TypeScript. If none of the list matches the repo, JavaScript is used and the report says so.

```ts
interface Ecosystem {
  id: string;
  detect(targetRoot: string): boolean;
  enforce(rule: Rule, classification: Classification): Check | null;
}
```

`enforce` returns one check or `null`. A check is an ESLint ban, an import boundary, a runtime assertion, a test-file requirement, or a path check (`forbid`, `require`, or `only`). Each one carries a failing example. The writer and the verifier already know those kinds.

**Another pattern.** Classification lives in the signal list in `src/classify.ts`. Emission lives in `src/extract.ts`. A new phrase needs both, or it will be labeled and then show up under "not mechanized." Add a regression next to `test/vanilla-worker.test.ts`.

The emitters today recognize, roughly:

- `` `src/ui` must not import from `src/server` ``
- `` never import from `src/legacy` ``, `` never add the package `left-pad` ``, `` no `@scope/pkg` ``
- `` do not call `legacyFetch` ``, `` do not use `console.log` ``
- `` delete the legacy `OldClient` ``, `` rename `LegacyClient` to `Client` ``
- `` never use the TypeScript `any` type ``
- `` throw if `amount` is negative ``
- `need an integration test` (also e2e and snapshot)
- `` **NO** `package.json` ``, and the same for `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `node_modules`, `tsconfig.json`, `vite.config.js`, `tailwind.config.js`, `webpack.config.js`
- `` a single self-contained file: `public/index.html` ``
- a fenced `node scripts/verify.mjs` under a "run this" paragraph

Bold and italic markers are stripped before matching, so `**NO**` and `**NEVER**` count.

## What it does not do

- It does not edit the target repo, and it does not delete the prompt lines for you.
- It does not prove a check against the target tree unless you run the generated files yourself. `rtc` proves them on the failing examples it writes.
- ESLint config `files` are `js` / `ts` and friends. A script inside an HTML file is not linted.
- Import boundaries are only `forbidden[].from.path` and `to.path`. The JSON is something dependency-cruiser can load; the built-in checker evaluates that subset.
- Path checks look at presence and at sibling files of the same extension. They do not read the file.
- The runtime emitter knows "throw if `name` is negative" and not latency budgets or cache headers. Those are classified and left as gaps.
- The heuristic is a phrase list. A rule it does not recognize becomes low-confidence judgment, even when a person would call it a test.
- The eval runner does not include a model. You bring the harness.
- There is no published package and no CI config in this repo.

## Roadmap

- Run the generated checks on the target tree and put that result in the report, next to the failing-example proof.
- Pull `<script>` out of HTML before linting.
- More runtime shapes: latency budgets, `max-age`, and allowlists.
- Ecosystems beyond JavaScript, starting from the `Ecosystem` interface above.
- Keep LLM classifications when the same rules are scanned again, so `generate` does not call the model twice.

## Contributing

```sh
npm test
```

That is the typecheck and the node:test suite, including an end-to-end `rtc run` on `fixtures/sample-repo` and a vanilla-worker fixture for bold bans, scoped packages, single-file rules, and fenced commands. Add a failing test for a phrase the tool mishandles before changing the matcher.

## License

[MIT](LICENSE).
