import path from "node:path";
import type { Check, Classification, Layer, Rule, VerifyResult } from "./types.js";
import { LAYERS } from "./types.js";
import { toPosix } from "./walk.js";

export interface ReportInput {
  target: string;
  outDir: string;
  cwd: string;
  files: string[];
  rules: Rule[];
  classifications: Classification[];
  provider: string;
  model: string | null;
  warnings: string[];
  checks: Check[];
  verification: VerifyResult[];
  cleanPassed: boolean;
  cleanDetail: string;
}

export interface ReportRule {
  id: string;
  text: string;
  heading: string;
  file: string;
  line: number;
  kind: string;
  layer: Layer;
  confidence: number;
  reason: string;
  method: string;
  check: null | { kind: Check["kind"]; mechanism: Check["mechanism"]; summary: string; fired: boolean };
  redundant: boolean;
}

export interface Report {
  target: string;
  outDir: string;
  classifier: { provider: string; model: string | null; warnings: string[] };
  files: string[];
  totals: {
    files: number;
    rules: number;
    enforcedByCode: number;
    promptOnly: number;
    notMechanized: number;
  };
  shares: {
    enforcedByCode: number;
    promptOnly: number;
    notMechanized: number;
  };
  byLayer: Record<Layer, { count: number; share: number; enforced: number }>;
  rules: ReportRule[];
  redundant: Array<{ id: string; file: string; line: number; text: string; summary: string }>;
  judgment: Array<{ id: string; file: string; line: number; text: string; evalTask: string }>;
  gaps: Array<{ id: string; file: string; line: number; text: string; layer: Layer; reason: string }>;
  verification: { fired: number; total: number; cleanPassed: boolean; cleanDetail: string; failures: string[] };
  nextSteps: string[];
}

function shareOf(part: number, whole: number): number {
  if (whole === 0) return 0;
  return Math.round((part / whole) * 1000) / 1000;
}

function percent(part: number, whole: number): string {
  if (whole === 0) return "0%";
  return `${((part / whole) * 100).toFixed(1)}%`;
}

function cell(text: string): string {
  return text.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
}

function clip(text: string, max = 88): string {
  const one = text.replace(/\s+/g, " ").trim();
  if (one.length <= max) return one;
  return `${one.slice(0, max - 1)}…`;
}

function relFrom(cwd: string, file: string): string {
  const rel = path.relative(cwd, file);
  if (rel.startsWith("..")) return file;
  return toPosix(rel || ".");
}

export function buildReport(input: ReportInput): Report {
  const classById = new Map(input.classifications.map((item) => [item.ruleId, item]));
  const checkById = new Map(input.checks.map((check) => [check.ruleId, check]));
  const verifyById = new Map(input.verification.map((item) => [item.ruleId, item]));
  const total = input.rules.length;

  const rules: ReportRule[] = input.rules.map((rule) => {
    const classification = classById.get(rule.id);
    const check = checkById.get(rule.id) ?? null;
    const verified = check ? verifyById.get(rule.id) : undefined;
    const layer = classification?.layer ?? "judgment";
    return {
      id: rule.id,
      text: rule.text,
      heading: rule.heading,
      file: rule.file,
      line: rule.line,
      kind: rule.kind,
      layer,
      confidence: classification?.confidence ?? 0,
      reason: classification?.reason ?? "",
      method: classification?.method ?? "heuristic",
      check: check
        ? {
            kind: check.kind,
            mechanism: check.mechanism,
            summary: check.summary,
            fired: verified?.fired ?? false,
          }
        : null,
      redundant: Boolean(check),
    };
  });

  const enforced = rules.filter((rule) => rule.check);
  const promptOnly = rules.filter((rule) => rule.layer === "judgment");
  const gaps = rules.filter((rule) => rule.layer !== "judgment" && !rule.check);

  const byLayer = Object.fromEntries(
    LAYERS.map((layer) => {
      const inLayer = rules.filter((rule) => rule.layer === layer);
      return [layer, { count: inLayer.length, share: shareOf(inLayer.length, total), enforced: inLayer.filter((rule) => rule.check).length }];
    }),
  ) as Report["byLayer"];

  const failures = input.verification.filter((item) => !item.fired).map((item) => `${item.ruleId}: ${item.detail}`);
  const outChecks = relFrom(input.cwd, path.join(input.outDir, "checks"));
  const outEvals = relFrom(input.cwd, path.join(input.outDir, "evals", "runner.mjs"));

  const nextSteps: string[] = [];
  if (enforced.length > 0) {
    const files = [...new Set(enforced.map((rule) => rule.file))].join(", ");
    nextSteps.push(
      `Delete ${enforced.length} redundant rule${enforced.length === 1 ? "" : "s"} from ${files}. A check now enforces each one, so the prompt copy only spends tokens.`,
    );
  }
  if (input.checks.some((check) => check.kind === "eslint")) {
    nextSteps.push(`Add the generated ESLint config to CI: npx eslint -c ${outChecks}/eslint.config.mjs src`);
  }
  if (input.checks.some((check) => check.kind === "boundary")) {
    nextSteps.push(
      `Run dependency-cruiser with ${outChecks}/dependency-cruiser.config.json, or keep the built-in check, which evaluates from.path and to.path.`,
    );
  }
  if (input.checks.some((check) => check.kind === "runtime")) {
    nextSteps.push(`Call the generated assertions in ${outChecks}/runtime from the real code path they describe.`);
  }
  if (input.checks.some((check) => check.kind === "test-presence")) {
    nextSteps.push(`Run ${outChecks}/require-test-file.mjs in CI so a missing integration test fails the build.`);
  }
  if (input.checks.some((check) => check.kind === "path")) {
    nextSteps.push(
      `Run ${outChecks}/path-check.mjs against the repo for forbidden toolchain files, required scripts, and single-file layouts.`,
    );
  }
  if (gaps.length > 0) {
    const listed = gaps.map((rule) => `${rule.id} (${rule.layer})`).join(", ");
    nextSteps.push(`Hand-write checks for ${gaps.length} deterministic rule${gaps.length === 1 ? "" : "s"} this prototype did not mechanize: ${listed}.`);
  }
  if (promptOnly.length > 0) {
    nextSteps.push(
      `Eval ${promptOnly.length} judgment-only rule${promptOnly.length === 1 ? "" : "s"}. Set RTC_HARNESS_COMMAND and run: node ${outEvals}`,
    );
  }
  if (input.provider === "heuristic") {
    nextSteps.push(
      "Re-run without --offline and with RTC_LLM_API_KEY or OPENAI_API_KEY so a model can second-guess ambiguous rules. RTC_LLM_BASE_URL and RTC_LLM_MODEL select an OpenAI-compatible endpoint.",
    );
  }
  if (!input.cleanPassed) {
    nextSteps.push(`The clean sample was rejected (${input.cleanDetail}). Narrow the generated rules before adopting them.`);
  }
  if (total === 0) {
    nextSteps.push("No instruction files found. Add AGENTS.md, CLAUDE.md, .cursor/rules, or skills/**/SKILL.md and run again.");
  }

  return {
    target: relFrom(input.cwd, path.resolve(input.target)),
    outDir: input.outDir,
    classifier: { provider: input.provider, model: input.model, warnings: input.warnings },
    files: input.files,
    totals: {
      files: input.files.length,
      rules: total,
      enforcedByCode: enforced.length,
      promptOnly: promptOnly.length,
      notMechanized: gaps.length,
    },
    shares: {
      enforcedByCode: shareOf(enforced.length, total),
      promptOnly: shareOf(promptOnly.length, total),
      notMechanized: shareOf(gaps.length, total),
    },
    byLayer,
    rules,
    redundant: enforced.map((rule) => ({
      id: rule.id,
      file: rule.file,
      line: rule.line,
      text: rule.text,
      summary: rule.check?.summary ?? "",
    })),
    judgment: promptOnly.map((rule) => ({
      id: rule.id,
      file: rule.file,
      line: rule.line,
      text: rule.text,
      evalTask: `eval-${rule.id}`,
    })),
    gaps: gaps.map((rule) => ({
      id: rule.id,
      file: rule.file,
      line: rule.line,
      text: rule.text,
      layer: rule.layer,
      reason: rule.reason,
    })),
    verification: {
      fired: input.verification.filter((item) => item.fired).length,
      total: input.verification.length,
      cleanPassed: input.cleanPassed,
      cleanDetail: input.cleanDetail,
      failures,
    },
    nextSteps,
  };
}

function classifierLine(report: Report): string {
  const { provider, model } = report.classifier;
  const llm = report.rules.filter((rule) => rule.method === "llm").length;
  const heuristic = report.rules.filter((rule) => rule.method === "heuristic").length;
  if (provider === "llm" && heuristic > 0 && llm > 0) {
    return `llm${model ? ` (${model})` : ""}, heuristic fallback for ${heuristic} rule${heuristic === 1 ? "" : "s"}`;
  }
  if (provider === "llm") return `llm${model ? ` (${model})` : ""}`;
  return "heuristic";
}

export function renderMarkdown(report: Report): string {
  const { totals } = report;
  const lines: string[] = [];
  lines.push("# rules-to-checks report");
  lines.push("");
  lines.push("Agent instructions work better when the codebase enforces them. This run separates rules a tool can decide from rules that still need judgment.");
  lines.push("");
  lines.push(`Target: \`${report.target}\``);
  lines.push(`Instruction files: ${totals.files}`);
  lines.push(`Rules: ${totals.rules}`);
  lines.push(`Classifier: ${classifierLine(report)}`);
  if (report.classifier.warnings.length > 0) {
    lines.push("");
    for (const warning of report.classifier.warnings) lines.push(`- ${warning}`);
  }
  lines.push("");
  lines.push("## Share");
  lines.push("");
  lines.push(`**${percent(totals.enforcedByCode, totals.rules)}** of rules have a generated check. **${percent(totals.promptOnly, totals.rules)}** stay prompts. **${percent(totals.notMechanized, totals.rules)}** look deterministic, but this prototype did not emit a check.`);
  lines.push("");
  lines.push("| | Rules | Share |");
  lines.push("| --- | ---: | ---: |");
  lines.push(`| Enforced by a generated check | ${totals.enforcedByCode} | ${percent(totals.enforcedByCode, totals.rules)} |`);
  lines.push(`| Still a prompt (judgment only) | ${totals.promptOnly} | ${percent(totals.promptOnly, totals.rules)} |`);
  lines.push(`| Deterministic, but no check emitted yet | ${totals.notMechanized} | ${percent(totals.notMechanized, totals.rules)} |`);
  lines.push(`| **Total** | **${totals.rules}** | |`);
  lines.push("");
  lines.push("Once a check exists, the instruction-file copy is redundant: the repo enforces the rule whether or not the agent remembers it.");
  lines.push("");
  lines.push("## By layer");
  lines.push("");
  lines.push("Layers are ordered from most deterministic to least. A rule is labeled with the strongest mechanism that could enforce it.");
  lines.push("");
  lines.push("| Layer | Rules | Share | Enforced |");
  lines.push("| --- | ---: | ---: | ---: |");
  for (const layer of LAYERS) {
    const row = report.byLayer[layer];
    lines.push(`| ${layer} | ${row.count} | ${percent(row.count, totals.rules)} | ${row.enforced} |`);
  }
  lines.push("");
  lines.push("## Redundant in the prompt");
  lines.push("");
  if (report.redundant.length === 0) {
    lines.push("No generated checks yet, so nothing in the instruction files is redundant.");
  } else {
    lines.push("These rules now have a deterministic check. Delete them from the instruction file when you adopt the check.");
    lines.push("");
    lines.push("| Rule | File | Check |");
    lines.push("| --- | --- | --- |");
    for (const rule of report.redundant) {
      lines.push(`| \`${rule.id}\` | ${rule.file}:${rule.line} | ${cell(rule.summary)} |`);
    }
  }
  lines.push("");
  lines.push("## Judgment rules to eval");
  lines.push("");
  if (report.judgment.length === 0) {
    lines.push("No judgment-only rules. Nothing left that needs a prompt.");
  } else {
    lines.push("No type, lint rule, test, or runtime assertion can decide these. They stay prompts, and the eval scaffold runs the same task with and without the rule.");
    lines.push("");
    lines.push("| Rule | File | Text |");
    lines.push("| --- | --- | --- |");
    for (const rule of report.judgment) {
      lines.push(`| \`${rule.id}\` | ${rule.file}:${rule.line} | ${cell(clip(rule.text))} |`);
    }
  }
  lines.push("");
  lines.push("## Not mechanized yet");
  lines.push("");
  if (report.gaps.length === 0) {
    lines.push("Every non-judgment rule has a generated check.");
  } else {
    lines.push("| Rule | Layer | Text |");
    lines.push("| --- | --- | --- |");
    for (const rule of report.gaps) {
      lines.push(`| \`${rule.id}\` | ${rule.layer} | ${cell(clip(rule.text))} |`);
    }
  }
  lines.push("");
  lines.push("## Check proof");
  lines.push("");
  if (report.verification.total === 0) {
    lines.push("No checks were generated.");
  } else {
    lines.push(
      `${report.verification.fired}/${report.verification.total} failing examples were rejected. Clean sample: ${report.verification.cleanPassed ? "passed" : "failed"}.`,
    );
    if (report.verification.failures.length > 0) {
      lines.push("");
      for (const failure of report.verification.failures) lines.push(`- ${failure}`);
    }
  }
  lines.push("");
  lines.push("## Next steps");
  lines.push("");
  report.nextSteps.forEach((step, index) => lines.push(`${index + 1}. ${step}`));
  lines.push("");
  lines.push("## Rules");
  lines.push("");
  for (const rule of report.rules) {
    const confidence = `${Math.round(rule.confidence * 100)}%`;
    const status = rule.check
      ? `${rule.check.summary} (${rule.check.fired ? "fired" : "did not fire"})`
      : rule.layer === "judgment"
        ? "prompt"
        : "no check emitted";
    lines.push(`### \`${rule.id}\` — ${rule.layer} — ${confidence} — ${rule.method}`);
    lines.push("");
    lines.push(rule.text);
    lines.push("");
    lines.push(`${rule.file}:${rule.line}. ${status}.`);
    lines.push("");
    lines.push(rule.reason);
    lines.push("");
  }
  return lines.join("\n");
}
