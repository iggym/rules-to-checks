<div align="center">
  <h1>Your AGENTS.md is a suggestion box.</h1>
  <p><code>rtc</code> reads AGENTS.md, CLAUDE.md, Cursor rules, Copilot instructions, and skills, and sorts every rule by the most deterministic way to enforce it. <strong>Each check ships with a failing example that proves it fires.</strong> Judgment rules get the same task with the rule and without it.</p>
  <p>Inspired by <a href="https://x.com/poteto/status/2130046873268334977">Lauren Tan on pushing agent judgment into determinism</a>.</p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/hero-dark.svg">
    <img src="assets/hero-light.svg" alt="A dashed AGENTS.md card of suggestions becomes solid checks: an import boundary, a banned import, a custom rule, and a with/without eval for the judgment rule." width="100%">
  </picture>
  <p>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-A78BFA" alt="MIT license"></a>
    <a href="package.json"><img src="https://img.shields.io/badge/node-%E2%89%A520-38BDF8" alt="Node 20 or newer"></a>
    <a href="tsconfig.json"><img src="https://img.shields.io/badge/TypeScript-34D399" alt="TypeScript"></a>
    <a href="#configuration"><img src="https://img.shields.io/badge/offline-no%20API%20key-FBBF24" alt="Offline mode needs no API key"></a>
    <a href="#what-you-get"><img src="https://img.shields.io/badge/checks-ESLint%20%2B%20boundaries-FB7185" alt="Checks are ESLint and import boundaries"></a>
  </p>
</div>

## See it run

Real output from `fixtures/sample-repo`: 6 instruction files, 18 rules, heuristic classifier, **13/13 failing examples rejected**.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/demo-dark.svg">
  <img src="assets/demo-light.svg" alt="Terminal showing rtc run on the sample repo: 72.2 percent of rules enforced by a check, 22.2 percent still prompts, 5.6 percent not mechanized, and 13 of 13 failing examples rejected." width="100%">
</picture>

## Quickstart

Node 20 or newer.

```sh
npm install
npm run build
npx rtc run fixtures/sample-repo --out .rules-to-checks --offline
```

`npm test` is the typecheck and the suite. `npx rtc` and `npx rules-to-checks` are the same command.

## Prompts ask. Checks enforce.

A rule in a prompt costs tokens every turn, and the build stays green if the agent ignores it. The same rule as a check fails the build. This one is from the sample: `` `src/ui` must not import from `src/server` ``.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/before-after-dark.svg">
  <img src="assets/before-after-light.svg" alt="Before: the import rule is a prompt that costs tokens and nothing fails if it is ignored. After: a dependency-cruiser boundary from src/ui to src/server, rejected by a failing example." width="100%">
</picture>

## The ladder

The label is the earliest layer that could decide the rule. Ties break toward the top. A rule above judgment with no emitter is **not mechanized**. It is not quietly filed as a prompt.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/ladder-dark.svg">
  <img src="assets/ladder-light.svg" alt="Determinism ladder: codebase-shape, static-analysis, tests, runtime, then a dashed judgment rung, and a hatched not-mechanized row for the sample OpenTelemetry trace." width="100%">
</picture>

| Layer | What `rtc` emits |
| --- | --- |
| codebase-shape | Ban on `any`. Custom rule for a deleted or renamed identifier. Forbidden toolchain files. A single-file layout. |
| static-analysis | `no-restricted-imports`, `no-restricted-syntax`, custom rules, dependency-cruiser `from.path` / `to.path`. |
| tests | A missing integration, e2e, or snapshot test fails. A `node` script named under the rule must exist. |
| runtime | A module that throws when a named value is negative, and an example that passes `-1`. |
| judgment | No check. A with/without eval task. |

## Pipeline

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/pipeline-dark.svg">
  <img src="assets/pipeline-light.svg" alt="Pipeline: scan, then classify, then a fork into generate and eval, then prove the failing example, then report." width="100%">
</picture>

`run` is the whole path. Each step is also its own command and writes JSON under `--out`.

## The sample, as a score

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/report-card-dark.svg">
  <img src="assets/report-card-light.svg" alt="Report card for the sample repo: 72.2 percent checks, 22.2 percent prompts, 5.6 percent not mechanized, 13 of 13 failing examples rejected. Layer counts are 2, 9, 1, 2, and 4." width="100%">
</picture>

<details>
<summary>Full report from that run</summary>

This is the summary `rtc` printed. The command also prints one section per rule.

# rules-to-checks report

Target: `fixtures/sample-repo`
Instruction files: 6
Rules: 18
Classifier: heuristic

**72.2%** of rules have a generated check. **22.2%** stay prompts. **5.6%** look deterministic, but this prototype did not emit a check.

| | Rules | Share |
| --- | ---: | ---: |
| Enforced by a generated check | 13 | 72.2% |
| Still a prompt (judgment only) | 4 | 22.2% |
| Deterministic, but no check emitted yet | 1 | 5.6% |

| Layer | Rules | Enforced |
| --- | ---: | ---: |
| codebase-shape | 2 | 2 |
| static-analysis | 9 | 9 |
| tests | 1 | 1 |
| runtime | 2 | 1 |
| judgment | 4 | 0 |

13/13 failing examples were rejected. Clean sample: passed.

The one gap is the sample's OpenTelemetry trace. It is classified as runtime, and no check was invented for it.

</details>

## What you get

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/features-dark.svg">
  <img src="assets/features-light.svg" alt="Six capabilities: Scan, Classify, Generate, Prove with a failing example, Eval with and without the rule, and Report." width="100%">
</picture>

> [!TIP]
> On a private zero-build worker repo, the same tool found one `AGENTS.md` and 16 rules. Four became checks. The forbid-toolchain and require-script checks passed on that tree. ESLint, using the generated config, was clean on the worker and the plain scripts. The single-file check **failed**, because `public/` had more HTML pages than the rule allowed. The HTML page itself was not linted. No API key was set, so that run was the heuristic only.

<details>
<summary>Commands and flags</summary>

```text
rtc scan      [target] [--out dir]
rtc classify  [target] [--out dir] [--offline]
rtc generate  [target] [--out dir] [--offline]
rtc eval      [target] [--out dir] [--offline]
rtc report    [target] [--out dir] [--offline] [--json]
rtc run       [target] [--out dir] [--offline] [--json]
```

`target` defaults to the current directory. `--out` defaults to `<target>/.rules-to-checks`.

| Flag | Effect |
| --- | --- |
| `--out <dir>` | Where rules, checks, evals, and the report are written. |
| `--offline` | Never call a model, even if a key is set. |
| `--json` | `report` and `run` print the report JSON instead of markdown. |
| `-h`, `--help` | Usage. Exit 0. No command exits 1 and prints usage. |

`scan` reads `AGENTS.md`, `CLAUDE.md`, `.cursorrules`, `.cursor/rules/**`, `.github/copilot-instructions.md`, and `skills/**/SKILL.md`. Top-level bullets are rules. An indented bullet stays on its parent. A paragraph is a rule when it is normative (`must`, `never`, `do not`, …) or starts with `run`, `verify`, `keep`, `protect`, `cache`, or `store`. A fenced `node`, `npm`, `npx`, `pnpm`, or `yarn` command directly under that paragraph is part of the rule. Other fences are ignored. Walks skip `node_modules`, `.git`, `dist`, `coverage`, `build`, `.next`, `.turbo`, and `.rules-to-checks`.

</details>

<a id="configuration"></a>

<details>
<summary>Configuration</summary>

No config file. The model client is OpenAI-compatible HTTP.

| Variable | Fallback | Default |
| --- | --- | --- |
| `RTC_LLM_API_KEY` | `OPENAI_API_KEY` | unset, so the heuristic runs |
| `RTC_LLM_BASE_URL` | `OPENAI_BASE_URL` | `https://api.openai.com/v1` |
| `RTC_LLM_MODEL` | `OPENAI_MODEL` | `gpt-4o-mini` |

`--offline`, or a missing key, uses the built-in heuristic and does not open a socket. A failed request, or a row with an unknown layer, falls back to the heuristic for the rules it could not use. The report says which classifier ran.

Pass a `ClassifierProvider` to `classifyRules` to use another client:

```ts
interface ClassifierProvider {
  readonly id: string;
  readonly model: string | null;
  classify(rules: Rule[]): Promise<ProviderHit[]>;
}
```

The eval runner shells out to commands you set. `instructions` is the rule text on the `with` arm and empty on the `without` arm. With no harness, the runner prints the task count and exits 0.

| Variable | Stdin | Stdout |
| --- | --- | --- |
| `RTC_HARNESS_COMMAND` | `{ "arm": "with" \| "without", "ruleId", "task", "instructions", "rubric" }` | `{ "output": "..." }` |
| `RTC_COMPARATOR_COMMAND` | `{ "ruleId", "task", "rubric", "withOutput", "withoutOutput" }` | `{ "winner": "with" \| "without" \| "tie", "notes" }` |

</details>

<details>
<summary>Extending it</summary>

`generateChecks` takes an `ecosystems` list. JavaScript and TypeScript are built in. If nothing matches, JavaScript is used and the report says so.

```ts
interface Ecosystem {
  id: string;
  detect(targetRoot: string): boolean;
  enforce(rule: Rule, classification: Classification): Check | null;
}
```

`enforce` returns one check or `null`. A check is an ESLint ban, an import boundary, a runtime assertion, a test-file requirement, or a path check (`forbid`, `require`, or `only`). Each one carries a failing example.

Classification lives in `src/classify.ts`. Emission lives in `src/extract.ts`. A new phrase needs both, or it is labeled and then listed as not mechanized. Add a regression next to `test/vanilla-worker.test.ts`.

The emitters recognize, roughly:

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

</details>

<details>
<summary>What it does not do</summary>

- It does not edit the target repo, and it does not delete the prompt lines for you.
- It does not prove a check against the target tree unless you run the generated files yourself. `rtc` proves them on the failing examples it writes.
- ESLint `files` are JavaScript and TypeScript. A script inside an HTML file is not linted.
- Import boundaries are `forbidden[].from.path` and `to.path`. The JSON loads in dependency-cruiser. The built-in checker evaluates that subset.
- Path checks look at presence and at sibling files of the same extension. They do not read the file.
- The runtime emitter knows "throw if `name` is negative", not latency budgets or cache headers. Those are classified and left as gaps.
- The heuristic is a phrase list. A rule it does not recognize becomes low-confidence judgment.
- The eval runner does not include a model. You bring the harness.
- There is no published package and no CI config in this repo.

</details>

<details>
<summary>Roadmap</summary>

- Run the generated checks on the target tree and put that next to the failing-example proof.
- Pull `<script>` out of HTML before linting.
- More runtime shapes: latency budgets, `max-age`, and allowlists.
- Ecosystems beyond JavaScript.
- Keep LLM classifications so `generate` does not call the model twice.

</details>

## Contributing

```sh
npm test
```

Add a failing test for a phrase the tool mishandles before changing the matcher.

## License

[MIT](LICENSE).
