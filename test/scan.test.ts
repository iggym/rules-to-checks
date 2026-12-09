import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { scanTarget } from "../src/scan.js";
import type { Rule } from "../src/types.js";
import { fixtureRoot } from "./helpers.js";

function find(rules: Rule[], snippet: string): Rule {
  const found = rules.filter((rule) => rule.text.includes(snippet));
  assert.equal(found.length, 1, snippet);
  return found[0];
}

describe("scan", () => {
  const scanned = scanTarget(fixtureRoot);

  it("finds the instruction files and ignores source files", () => {
    assert.deepEqual(scanned.files, [
      ".cursor/rules/boundaries.mdc",
      ".cursorrules",
      ".github/copilot-instructions.md",
      "AGENTS.md",
      "CLAUDE.md",
      "skills/review/SKILL.md",
    ]);
  });

  it("splits the fixture into one rule per instruction", () => {
    assert.equal(scanned.rules.length, 18);
    assert.equal(new Set(scanned.rules.map((rule) => rule.id)).size, 18);
    assert.equal(scanned.rules.some((rule) => rule.text.includes("ignoredExample")), false);
  });

  it("folds nested bullets into the parent rule", () => {
    const legacy = find(scanned.rules, "Never import from `src/legacy`");
    assert.match(legacy.text, /oldApi\.ts/);
  });

  it("keeps frontmatter as metadata and records the body line", () => {
    const workers = find(scanned.rules, "src/workers");
    assert.equal(workers.file, ".cursor/rules/boundaries.mdc");
    assert.equal(workers.description, "Workers stay off the database driver");
    assert.equal(workers.globs, "src/workers/**");
    const lines = fs.readFileSync(path.join(fixtureRoot, workers.file), "utf8").split(/\r?\n/);
    assert.match(lines[workers.line - 1], /src\/workers/);
    assert.equal(workers.kind, "cursor-rule");
  });

  it("is stable across runs", () => {
    const again = scanTarget(fixtureRoot);
    assert.deepEqual(again.rules.map((rule) => rule.id), scanned.rules.map((rule) => rule.id));
  });

  it("does not read instruction files inside node_modules", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "rtc-scan-"));
    fs.mkdirSync(path.join(root, "node_modules", "pkg"), { recursive: true });
    fs.writeFileSync(path.join(root, "AGENTS.md"), "- Never call `realRule`.\n");
    fs.writeFileSync(path.join(root, "node_modules", "pkg", "AGENTS.md"), "- Never call `hiddenRule`.\n");
    const result = scanTarget(root);
    assert.equal(result.rules.length, 1);
    assert.match(result.rules[0].text, /realRule/);
  });
});
