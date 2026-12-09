import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { classifyHeuristic } from "../src/classify.js";
import { extractCheck } from "../src/extract.js";
import { generateChecks } from "../src/generate.js";
import { javascriptEcosystem, type Ecosystem } from "../src/registry.js";
import { scanTarget } from "../src/scan.js";
import { fixtureRoot, repoRoot, rule } from "./helpers.js";

describe("generate", () => {
  it("turns a rename into a custom identifier ban", () => {
    const item = rule("Rename `LegacyClient` to `Client` with a codemod, not a find-and-replace.");
    const check = extractCheck(item, "codebase-shape");
    assert.equal(check?.kind, "eslint");
    if (check?.kind === "eslint") {
      assert.equal(check.mechanism, "custom-rule");
      assert.match(check.customRule?.source ?? "", /LegacyClient/);
      assert.match(check.example.contents, /new LegacyClient/);
    }
  });

  it("rejects every failing example from the fixture and accepts a clean file", () => {
    const scanned = scanTarget(fixtureRoot);
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "rtc-gen-"));
    const result = generateChecks({
      target: fixtureRoot,
      outDir,
      rules: scanned.rules,
      classifications: scanned.rules.map((item) => classifyHeuristic(item)),
    });
    assert.equal(result.assumedEcosystem, false);
    assert.deepEqual(result.ecosystems, ["javascript"]);
    assert.equal(result.checks.length, 13);
    assert.equal(result.cleanPassed, true, result.cleanDetail);
    assert.equal(result.verification.length, 13);
    const missed = result.verification.filter((item) => !item.fired);
    assert.deepEqual(missed, []);

    const cruiser = JSON.parse(fs.readFileSync(path.join(outDir, "checks", "dependency-cruiser.config.json"), "utf8")) as {
      forbidden: Array<{ from: { path: string }; to: { path: string } }>;
    };
    assert.equal(cruiser.forbidden.length, 3);
    assert.match(JSON.stringify(cruiser), /src\/ui/);

    const runtime = result.checks.find((check) => check.kind === "runtime");
    assert.ok(runtime && runtime.kind === "runtime");
    return import(pathToFileURL(path.join(outDir, "checks", runtime.moduleFilename)).href).then((mod: Record<string, (value: number) => number>) => {
      const fn = mod[runtime.exportName];
      assert.equal(fn(2), 2);
      assert.throws(() => fn(-1), /non-negative/);
    });
  });

  it("loads the emitted ESLint config outside this repo and rejects the examples", () => {
    const scanned = scanTarget(fixtureRoot);
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "rtc-eslint-"));
    try {
      generateChecks({
        target: fixtureRoot,
        outDir,
        rules: scanned.rules,
        classifications: scanned.rules.map((item) => classifyHeuristic(item)),
      });
      const eslintBin = path.join(repoRoot, "node_modules", "eslint", "bin", "eslint.js");
      const checksDir = path.join(outDir, "checks");
      const bad = spawnSync(process.execPath, [eslintBin, "-c", "eslint.config.mjs", "--no-ignore", "examples"], {
        cwd: checksDir,
        encoding: "utf8",
      });
      assert.notEqual(bad.status, 0, bad.stdout + bad.stderr);
      assert.match(bad.stdout + bad.stderr, /\[r-/);
      const clean = spawnSync(process.execPath, [eslintBin, "-c", "eslint.config.mjs", "--no-ignore", "clean.ts"], {
        cwd: checksDir,
        encoding: "utf8",
      });
      assert.equal(clean.status, 0, clean.stdout + clean.stderr);
      const outside = fs.mkdtempSync(path.join(os.tmpdir(), "rtc-target-"));
      fs.writeFileSync(path.join(outside, "bad.js"), 'import leftPad from "left-pad";\nexport const padded = leftPad;\n');
      fs.writeFileSync(path.join(outside, "ok.js"), "export const value = 1;\n");
      const config = path.join(checksDir, "eslint.config.mjs");
      const remoteBad = spawnSync(process.execPath, [eslintBin, "-c", config, "--no-ignore", "bad.js"], {
        cwd: outside,
        encoding: "utf8",
      });
      assert.notEqual(remoteBad.status, 0, remoteBad.stdout + remoteBad.stderr);
      assert.match(remoteBad.stdout + remoteBad.stderr, /left-pad|\[r-/);
      const remoteOk = spawnSync(process.execPath, [eslintBin, "-c", config, "--no-ignore", "ok.js"], {
        cwd: outside,
        encoding: "utf8",
      });
      assert.equal(remoteOk.status, 0, remoteOk.stdout + remoteOk.stderr);
      fs.rmSync(outside, { recursive: true, force: true });
    } finally {
      fs.rmSync(outDir, { recursive: true, force: true });
    }
  });

  it("calls a registered ecosystem and assumes JavaScript when nothing matches", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "rtc-eco-"));
    fs.writeFileSync(path.join(root, "pyproject.toml"), "[project]\nname = \"demo\"\n");
    fs.writeFileSync(path.join(root, "AGENTS.md"), "- Do not call `eval`.\n");
    const scanned = scanTarget(root);
    let seen = 0;
    const python: Ecosystem = {
      id: "python",
      detect: (dir) => fs.existsSync(path.join(dir, "pyproject.toml")),
      enforce() {
        seen += 1;
        return null;
      },
    };
    const plugged = generateChecks({
      target: root,
      outDir: path.join(root, "out-plugged"),
      rules: scanned.rules,
      classifications: scanned.rules.map((item) => classifyHeuristic(item)),
      ecosystems: [javascriptEcosystem, python],
    });
    assert.equal(seen, 1);
    assert.deepEqual(plugged.ecosystems, ["python"]);
    assert.equal(plugged.checks.length, 0);

    const bare = fs.mkdtempSync(path.join(os.tmpdir(), "rtc-bare-"));
    fs.writeFileSync(path.join(bare, "AGENTS.md"), "- Do not call `eval`.\n");
    const bareScan = scanTarget(bare);
    const assumed = generateChecks({
      target: bare,
      outDir: path.join(bare, "out"),
      rules: bareScan.rules,
      classifications: bareScan.rules.map((item) => classifyHeuristic(item)),
    });
    assert.equal(assumed.assumedEcosystem, true);
    assert.equal(assumed.checks.length, 1);
    assert.equal(assumed.verification[0].fired, true);
  });
});
