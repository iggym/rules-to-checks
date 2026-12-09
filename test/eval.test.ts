import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { classifyHeuristic } from "../src/classify.js";
import { judgmentTasks, writeEvals } from "../src/eval.js";
import { scanTarget } from "../src/scan.js";
import { fixtureRoot } from "./helpers.js";

describe("eval", () => {
  const rules = scanTarget(fixtureRoot).rules;
  const classifications = rules.map((item) => classifyHeuristic(item));

  it("scaffolds one task per judgment rule and keeps the rule out of the without arm", () => {
    const tasks = judgmentTasks(rules, classifications);
    assert.equal(tasks.length, 4);
    for (const task of tasks) {
      assert.equal(task.arms.with.instructions, task.rule);
      assert.equal(task.arms.without.instructions, "");
      assert.equal(task.task.includes(task.rule), false);
      assert.ok(task.rubric.length >= 2);
    }
  });

  it("runs the runner with and without a harness", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rtc-eval-"));
    writeEvals(dir, judgmentTasks(rules, classifications));
    const runner = path.join(dir, "evals", "runner.mjs");
    const idle = spawnSync(process.execPath, [runner], { encoding: "utf8" });
    assert.equal(idle.status, 0, idle.stderr);
    assert.match(idle.stdout, /Scaffold ready: 4/);

    const harness = path.join(dir, "harness.mjs");
    fs.writeFileSync(
      harness,
      [
        "let data = '';",
        "process.stdin.setEncoding('utf8');",
        "process.stdin.on('data', (chunk) => { data += chunk; });",
        "process.stdin.on('end', () => {",
        "  const input = JSON.parse(data);",
        "  const output = input.arm === 'with' ? 'with:' + input.instructions.length : 'without';",
        "  process.stdout.write(JSON.stringify({ output }));",
        "});",
        "",
      ].join("\n"),
    );
    const ran = spawnSync(process.execPath, [runner], {
      encoding: "utf8",
      env: { ...process.env, RTC_HARNESS_COMMAND: `${process.execPath} ${harness}` },
    });
    assert.equal(ran.status, 0, ran.stderr + ran.stdout);
    const results = JSON.parse(fs.readFileSync(path.join(dir, "evals", "results.json"), "utf8")) as {
      results: Array<{ with: { output: string }; without: { output: string } }>;
    };
    assert.equal(results.results.length, 4);
    for (const result of results.results) {
      assert.match(result.with.output, /^with:\d+/);
      assert.equal(result.without.output, "without");
    }
  });
});
