/** Layers from most deterministic to least. Judgment is the residue. */
export const LAYERS = [
  "codebase-shape",
  "static-analysis",
  "tests",
  "runtime",
  "judgment",
] as const;

export type Layer = (typeof LAYERS)[number];

export type InstructionKind =
  | "agents"
  | "claude"
  | "cursorrules"
  | "cursor-rule"
  | "copilot"
  | "skill";

export interface Rule {
  id: string;
  text: string;
  heading: string;
  file: string;
  kind: InstructionKind;
  line: number;
  description?: string;
  globs?: string;
}

export interface Classification {
  ruleId: string;
  layer: Layer;
  reason: string;
  /** 0 to 1. */
  confidence: number;
  method: "heuristic" | "llm";
}

export type CheckMechanism =
  | "no-restricted-imports"
  | "no-restricted-syntax"
  | "custom-rule"
  | "import-boundary"
  | "runtime-invariant"
  | "test-presence"
  | "forbidden-path"
  | "required-path"
  | "single-file";

interface CheckBase {
  ruleId: string;
  /** One line for the report, e.g. "ban import src/legacy". */
  summary: string;
  message: string;
  mechanism: CheckMechanism;
}

export interface EslintCheck extends CheckBase {
  kind: "eslint";
  mechanism: "no-restricted-imports" | "no-restricted-syntax" | "custom-rule";
  /** Marker embedded in the lint message so a firing is attributable. */
  marker: string;
  importPath?: { name: string; patterns: string[] };
  syntaxSelector?: string;
  customRule?: { name: string; filename: string; source: string };
  example: { filename: string; contents: string };
}

export interface BoundaryCheck extends CheckBase {
  kind: "boundary";
  mechanism: "import-boundary";
  name: string;
  from: string;
  to: string;
  /** Path the boundary rule sees, posix, relative to a virtual repo root. */
  modulePath: string;
  example: { filename: string; contents: string };
}

export interface RuntimeCheck extends CheckBase {
  kind: "runtime";
  mechanism: "runtime-invariant";
  exportName: string;
  moduleFilename: string;
  moduleSource: string;
  example: { filename: string; contents: string };
  /** Substring that must appear when the failing example runs. */
  firedNeedle: string;
}

export interface TestPresenceCheck extends CheckBase {
  kind: "test-presence";
  mechanism: "test-presence";
  filenamePattern: string;
  exampleDir: string;
  exampleFiles: { filename: string; contents: string }[];
}

export interface PathCheck extends CheckBase {
  kind: "path";
  mechanism: "forbidden-path" | "required-path" | "single-file";
  /** forbid: path must be absent. require: path must exist. only: no sibling with the same extension. */
  mode: "forbid" | "require" | "only";
  paths: string[];
  exampleDir: string;
  exampleFiles: { filename: string; contents: string }[];
}

export type Check = EslintCheck | BoundaryCheck | RuntimeCheck | TestPresenceCheck | PathCheck;

export interface VerifyResult {
  ruleId: string;
  kind: Check["kind"];
  mechanism: CheckMechanism;
  fired: boolean;
  detail: string;
}

export interface EvalTask {
  id: string;
  ruleId: string;
  file: string;
  line: number;
  rule: string;
  task: string;
  rubric: string[];
  arms: {
    with: { instructions: string };
    without: { instructions: string };
  };
}

export function isLayer(value: string): value is Layer {
  return (LAYERS as readonly string[]).includes(value);
}
