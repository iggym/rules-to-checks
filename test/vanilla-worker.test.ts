import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { classifyHeuristic } from "../src/classify.js";
import { extractCheck } from "../src/extract.js";
import { generateChecks } from "../src/generate.js";
import { scanTarget } from "../src/scan.js";
import { repoRoot } from "./helpers.js";

const root = path.join(repoRoot, "fixtures", "vanilla-worker");

function ruleBy(snippet: string) {
  const found = scanTarget(root).rules.filter((rule) => rule.text.includes(snippet));
  assert.equal(found.length, 1, snippet);
  return found[0];
}

describe("vanilla worker instruction files", () => {
  const scanned = scanTarget(root);

  it("keeps a fenced command on the verification paragraph and ignores other fences", () => {
    const verify = scanned.rules.find((rule) => rule.text.includes("verification suite"));
    assert.ok(verify);
    assert.match(verify.text, /node scripts\/verify\.mjs/);
    assert.equal(scanned.rules.some((rule) => rule.text.includes("ignoredExample")), false);
  });

  it("does not file bold bans and runtime budgets as low-confidence judgment", () => {
    const cases: Array<[string, string]> = [
      ["package.json", "codebase-shape"],
      ["single self-contained file", "codebase-shape"],
      ["@supabase/supabase-js", "static-analysis"],
      ["without Node build tooling", "codebase-shape"],
      ["NEVER", "tests"],
      ["client-side", "tests"],
      ["10 ms", "runtime"],
      ["max-age=900", "runtime"],
      ["verification suite", "tests"],
    ];
    assert.equal(scanned.rules.length, cases.length);
    for (const [snippet, layer] of cases) {
      const rule = ruleBy(snippet);
      const classification = classifyHeuristic(rule);
      assert.equal(classification.layer, layer, rule.text);
      assert.ok(classification.confidence > 0.6, rule.text);
      assert.doesNotMatch(classification.reason, /Nothing in the rule maps/);
    }
  });

  it("emits checks for toolchain files, a scoped package, a single file, and a required script", () => {
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "rtc-vanilla-"));
    const rules = scanned.rules;
    const result = generateChecks({
      target: root,
      outDir,
      rules,
      classifications: rules.map((rule) => classifyHeuristic(rule)),
    });
    const bySummary = new Map(result.checks.map((check) => [check.summary, check]));
    assert.equal(bySummary.get("forbid package.json, package-lock.json, node_modules")?.mechanism, "forbidden-path");
    assert.equal(bySummary.get("only public/index.html")?.mechanism, "single-file");
    assert.equal(bySummary.get("ban package @supabase/supabase-js")?.mechanism, "no-restricted-imports");
    assert.equal(bySummary.get("require scripts/verify.mjs")?.mechanism, "required-path");
    assert.equal(extractCheck(ruleBy("NEVER"), "tests"), null);
    assert.equal(extractCheck(ruleBy("10 ms"), "runtime"), null);
    const missed = result.verification.filter((item) => !item.fired);
    assert.deepEqual(
      missed.map((item) => item.detail),
      [],
    );
    assert.equal(result.cleanPassed, true, result.cleanDetail);
  });
});
