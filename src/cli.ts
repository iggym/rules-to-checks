#!/usr/bin/env node
import path from "node:path";
import { parseArgs } from "node:util";
import { runPipeline, type Stage } from "./pipeline.js";

const COMMANDS: Record<string, Stage | "run"> = {
  scan: "scan",
  classify: "classify",
  generate: "generate",
  eval: "eval",
  report: "report",
  run: "run",
};

const HELP = `rules-to-checks (rtc) — turn agent instructions into deterministic checks

Usage:
  rtc scan [target] [--out dir]
  rtc classify [target] [--out dir] [--offline]
  rtc generate [target] [--out dir] [--offline]
  rtc eval [target] [--out dir] [--offline]
  rtc report [target] [--out dir] [--offline] [--json]
  rtc run [target] [--out dir] [--offline] [--json]

target defaults to the current directory.
--out defaults to <target>/.rules-to-checks.

scan       Find AGENTS.md, CLAUDE.md, .cursor/rules, .cursorrules,
           .github/copilot-instructions.md, and skills/**/SKILL.md,
           and split them into rules.
classify   Label each rule with the most deterministic layer that could
           enforce it. Uses an OpenAI-compatible API when RTC_LLM_API_KEY
           or OPENAI_API_KEY is set; otherwise a built-in heuristic.
           RTC_LLM_BASE_URL, OPENAI_BASE_URL, RTC_LLM_MODEL, OPENAI_MODEL
           select the endpoint. --offline forces the heuristic.
generate   Emit ESLint rules, dependency-cruiser boundary config, runtime
           assertions, path checks, and test-presence checks, plus a
           failing example for each. Runs the examples to prove the
           checks fire.
eval       Scaffold a with/without eval for judgment-only rules.
report     Print the share enforced by code versus by prompt, which
           prompt rules are now redundant, and next steps.
run        scan, classify, generate, eval, and report.

The short binary name is rtc. rules-to-checks is the same command.
`;

class UsageError extends Error {}

function layerCounts(classifications: { layer: string }[]): string {
  const counts = new Map<string, number>();
  for (const item of classifications) counts.set(item.layer, (counts.get(item.layer) ?? 0) + 1);
  return [...counts.entries()].map(([layer, count]) => `${layer} ${count}`).join(", ");
}

async function main(): Promise<void> {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args: process.argv.slice(2),
      options: {
        out: { type: "string" },
        offline: { type: "boolean", default: false },
        json: { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
      allowPositionals: true,
      strict: true,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new UsageError(`${message}\n\n${HELP}`);
  }

  if (parsed.values.help || parsed.positionals.length === 0) {
    process.stdout.write(HELP);
    if (parsed.positionals.length === 0 && !parsed.values.help) process.exitCode = 1;
    return;
  }

  const command = parsed.positionals[0];
  const stageName = COMMANDS[command];
  if (!stageName) throw new UsageError(`Unknown command "${command}".\n\n${HELP}`);
  if (parsed.positionals.length > 2) throw new UsageError("Pass at most one target directory.\n\n" + HELP);

  const target = path.resolve(parsed.positionals[1] ?? ".");
  const outFlag = parsed.values.out;
  const outDir = path.resolve(typeof outFlag === "string" ? outFlag : path.join(target, ".rules-to-checks"));
  const offline = parsed.values.offline === true;
  const asJson = parsed.values.json === true;
  try {
    await fsAccess(target);
  } catch {
    throw new UsageError(`Target directory not found: ${target}`);
  }

  const stage: Stage = stageName === "run" ? "report" : stageName;
  const result = await runPipeline({
    target,
    outDir,
    stage,
    offline,
    cwd: process.cwd(),
  });

  if (stage === "scan") {
    console.log(`Found ${result.scan.rules.length} rules in ${result.scan.files.length} files.`);
    console.log(`Wrote ${path.join(outDir, "rules.json")}`);
  } else if (stage === "classify" && result.classify) {
    console.log(`Classified ${result.classify.classifications.length} rules with ${result.classify.provider}.`);
    console.log(layerCounts(result.classify.classifications));
    for (const warning of result.classify.warnings) console.error(warning);
  } else if (stage === "generate" && result.generate) {
    const fired = result.generate.verification.filter((item) => item.fired).length;
    console.log(`Wrote ${result.generate.checks.length} checks to ${path.join(outDir, "checks")}.`);
    console.log(`${fired}/${result.generate.verification.length} failing examples were rejected.`);
    if (!result.generate.cleanPassed) console.error(`Clean sample failed: ${result.generate.cleanDetail}`);
    for (const warning of result.generate.warnings) console.error(warning);
  } else if (stage === "eval") {
    console.log(`Scaffolded ${result.tasks.length} eval tasks in ${path.join(outDir, "evals")}.`);
  } else if (result.report) {
    if (asJson) console.log(JSON.stringify({ ...result.report.data, generatedAt: new Date().toISOString() }, null, 2));
    else process.stdout.write(result.report.markdown.endsWith("\n") ? result.report.markdown : `${result.report.markdown}\n`);
    const failed = result.generate?.verification.some((item) => !item.fired) || result.generate?.cleanPassed === false;
    if (failed) process.exitCode = 1;
  }

  if (stage === "generate" && result.generate) {
    const failed = result.generate.verification.some((item) => !item.fired) || !result.generate.cleanPassed;
    if (failed) process.exitCode = 1;
  }
}

async function fsAccess(dir: string): Promise<void> {
  const { access } = await import("node:fs/promises");
  await access(dir);
}

main().catch((error: unknown) => {
  if (error instanceof UsageError) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }
  console.error(error instanceof Error ? error.stack : error);
  process.exitCode = 1;
});
