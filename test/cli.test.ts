import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { cliPath, fixtureRoot } from "./helpers.js";

describe("cli", () => {
  it("runs the fixture end to end and writes the report", () => {
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "rtc-cli-"));
    const run = spawnSync(process.execPath, [cliPath, "run", fixtureRoot, "--out", outDir, "--offline"], {
      encoding: "utf8",
    });
    assert.equal(run.status, 0, run.stderr + run.stdout);
    assert.match(run.stdout, /# rules-to-checks report/);
    assert.match(run.stdout, /Enforced by a generated check/);
    const json = JSON.parse(fs.readFileSync(path.join(outDir, "report.json"), "utf8")) as {
      totals: { enforcedByCode: number; rules: number };
      verification: { fired: number; total: number };
      generatedAt: string;
    };
    assert.equal(json.totals.rules, 18);
    assert.equal(json.totals.enforcedByCode, 13);
    assert.equal(json.verification.fired, json.verification.total);
    assert.ok(json.generatedAt);
    assert.equal(fs.existsSync(path.join(outDir, "checks", "eslint.config.mjs")), true);
    assert.equal(fs.existsSync(path.join(outDir, "evals", "runner.mjs")), true);
  });

  it("prints help for an unknown command", () => {
    const run = spawnSync(process.execPath, [cliPath, "nope"], { encoding: "utf8" });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /Unknown command/);
  });
});
