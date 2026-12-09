import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { runPipeline } from "../src/pipeline.js";
import { fixtureRoot } from "./helpers.js";

describe("report", () => {
  it("sums the shares and names redundant, judgment, and gap rules", async () => {
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "rtc-report-"));
    const result = await runPipeline({
      target: fixtureRoot,
      outDir,
      offline: true,
      stage: "report",
      cwd: outDir,
    });
    const report = result.report;
    assert.ok(report);
    const { data, markdown } = report;
    const { totals, shares } = data;
    assert.equal(totals.rules, 18);
    assert.equal(totals.enforcedByCode + totals.promptOnly + totals.notMechanized, totals.rules);
    assert.equal(totals.enforcedByCode, 13);
    assert.equal(totals.promptOnly, 4);
    assert.equal(totals.notMechanized, 1);
    const shareSum = shares.enforcedByCode + shares.promptOnly + shares.notMechanized;
    assert.ok(Math.abs(shareSum - 1) < 0.001, String(shareSum));
    assert.equal(data.redundant.length, 13);
    assert.equal(data.judgment.length, 4);
    assert.match(data.gaps[0].text, /OpenTelemetry/);
    assert.equal(data.verification.fired, data.verification.total);
    assert.equal(data.verification.cleanPassed, true);
    assert.match(markdown, /## Redundant in the prompt/);
    assert.match(markdown, /## Judgment rules to eval/);
    assert.match(markdown, /## Next steps/);
    assert.match(markdown, /72\.2%/);
    assert.equal(fs.existsSync(path.join(outDir, "report.md")), true);
    assert.equal(fs.existsSync(path.join(outDir, "report.json")), true);
    assert.equal(fs.existsSync(path.join(outDir, "evals", "tasks.json")), true);
    const roundTrip = fs.readFileSync(path.join(outDir, "report.md"), "utf8");
    assert.equal(roundTrip, markdown.endsWith("\n") ? markdown : `${markdown}\n`);
  });

  it("reports an empty target without crashing", async () => {
    const target = fs.mkdtempSync(path.join(os.tmpdir(), "rtc-empty-"));
    const result = await runPipeline({
      target,
      outDir: path.join(target, ".rules-to-checks"),
      offline: true,
      stage: "report",
    });
    assert.equal(result.report?.data.totals.rules, 0);
    assert.match(result.report?.markdown ?? "", /No instruction files found/);
  });
});
