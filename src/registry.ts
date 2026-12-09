import fs from "node:fs";
import path from "node:path";
import type { Check, Classification, Rule } from "./types.js";
import { extractCheck } from "./extract.js";
import { walkFiles } from "./walk.js";

/**
 * An ecosystem turns a classified rule into a check for one language stack.
 * Register another by passing it to generateChecks. detect() should be cheap
 * and true only when the target repo actually uses the stack.
 */
export interface Ecosystem {
  id: string;
  detect(targetRoot: string): boolean;
  enforce(rule: Rule, classification: Classification): Check | null;
}

export function detectJavaScript(root: string): boolean {
  if (fs.existsSync(path.join(root, "package.json"))) return true;
  if (fs.existsSync(path.join(root, "tsconfig.json"))) return true;
  return walkFiles(root).some((file) => /\.(tsx?|jsx?|mjs|cjs)$/.test(file));
}

export const javascriptEcosystem: Ecosystem = {
  id: "javascript",
  detect: detectJavaScript,
  enforce(rule, classification) {
    return extractCheck(rule, classification.layer);
  },
};

export const builtinEcosystems: Ecosystem[] = [javascriptEcosystem];
