import fs from "node:fs";
import path from "node:path";
import { classifyRules, type ClassifyOptions, type ClassifyResult } from "./classify.js";
import { judgmentTasks, writeEvals } from "./eval.js";
import { generateChecks, type GenerateResult } from "./generate.js";
import { buildReport, renderMarkdown, type Report } from "./report.js";
import type { Ecosystem } from "./registry.js";
import { scanTarget, type ScanResult } from "./scan.js";
import type { EvalTask } from "./types.js";

export type Stage = "scan" | "classify" | "generate" | "eval" | "report";

export interface PipelineOptions extends ClassifyOptions {
  target: string;
  outDir: string;
  cwd?: string;
  ecosystems?: Ecosystem[];
  stage: Stage;
}

export interface PipelineResult {
  scan: ScanResult;
  classify: ClassifyResult | null;
  generate: GenerateResult | null;
  tasks: EvalTask[];
  report: { markdown: string; data: Report } | null;
}

function writeJson(file: string, data: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
}

export async function runPipeline(options: PipelineOptions): Promise<PipelineResult> {
  const stage = options.stage;
  const scan = scanTarget(options.target);
  writeJson(path.join(options.outDir, "rules.json"), scan);

  const needsClassify = stage !== "scan";
  const classify = needsClassify
    ? await classifyRules(scan.rules, {
        offline: options.offline,
        env: options.env,
        fetchImpl: options.fetchImpl,
        provider: options.provider,
        chunkSize: options.chunkSize,
      })
    : null;
  if (classify) writeJson(path.join(options.outDir, "classifications.json"), classify);

  const needsGenerate = stage === "generate" || stage === "report";
  const generate =
    needsGenerate && classify
      ? generateChecks({
          target: options.target,
          outDir: options.outDir,
          rules: scan.rules,
          classifications: classify.classifications,
          ecosystems: options.ecosystems,
        })
      : null;

  const needsEval = stage === "eval" || stage === "report";
  const tasks = needsEval && classify ? judgmentTasks(scan.rules, classify.classifications) : [];
  if (needsEval) writeEvals(options.outDir, tasks);

  let report: PipelineResult["report"] = null;
  if (stage === "report" && classify && generate) {
    const data = buildReport({
      target: options.target,
      outDir: options.outDir,
      cwd: options.cwd ?? process.cwd(),
      files: scan.files,
      rules: scan.rules,
      classifications: classify.classifications,
      provider: classify.provider,
      model: classify.model,
      warnings: [...scan.warnings, ...classify.warnings, ...generate.warnings],
      checks: generate.checks,
      verification: generate.verification,
      cleanPassed: generate.cleanPassed,
      cleanDetail: generate.cleanDetail,
    });
    const markdown = renderMarkdown(data);
    const json = { ...data, generatedAt: new Date().toISOString() };
    fs.writeFileSync(path.join(options.outDir, "report.md"), markdown.endsWith("\n") ? markdown : `${markdown}\n`);
    writeJson(path.join(options.outDir, "report.json"), json);
    report = { markdown, data };
  }

  return { scan, classify, generate, tasks, report };
}
