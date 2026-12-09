import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Rule } from "../src/types.js";
import { ruleId } from "../src/scan.js";

const here = path.dirname(fileURLToPath(import.meta.url));

export const repoRoot = path.resolve(here, "../..");
export const fixtureRoot = path.join(repoRoot, "fixtures", "sample-repo");
export const cliPath = path.join(repoRoot, "dist", "src", "cli.js");

export function rule(text: string, heading = "", file = "AGENTS.md"): Rule {
  const normalized = text.replace(/\s+/g, " ").trim();
  return {
    id: ruleId(file, normalized),
    text: normalized,
    heading,
    file,
    kind: "agents",
    line: 1,
  };
}
