import path from "node:path";
import { parse } from "@typescript-eslint/parser";

export interface BoundaryRule {
  name: string;
  comment: string;
  severity: "error";
  from: { path: string };
  to: { path: string };
}

/** Subset of a dependency-cruiser config: forbidden from.path / to.path rules. */
export interface BoundaryConfig {
  forbidden: BoundaryRule[];
}

export interface BoundaryViolation {
  name: string;
  file: string;
  specifier: string;
  resolved: string;
}

type AstNode = { type: string; [key: string]: unknown };

function isNode(value: unknown): value is AstNode {
  return Boolean(value) && typeof value === "object" && typeof (value as { type?: unknown }).type === "string";
}

const SKIP_KEYS = new Set(["loc", "range", "start", "end", "parent", "tokens", "comments"]);

function walk(node: unknown, visit: (node: AstNode) => void): void {
  if (!isNode(node)) return;
  visit(node);
  for (const [key, value] of Object.entries(node)) {
    if (SKIP_KEYS.has(key)) continue;
    if (Array.isArray(value)) {
      for (const child of value) walk(child, visit);
      continue;
    }
    walk(value, visit);
  }
}

function literalValue(node: unknown): string | null {
  if (!isNode(node)) return null;
  if ((node.type === "Literal" || node.type === "StringLiteral") && typeof node.value === "string") {
    return node.value;
  }
  return null;
}

export function listImportSpecifiers(code: string): string[] {
  const ast = parse(code, {
    ecmaVersion: "latest",
    sourceType: "module",
    loc: false,
    range: false,
    tokens: false,
    comment: false,
    jsx: false,
  });
  const specs: string[] = [];
  walk(ast, (node) => {
    if (
      node.type === "ImportDeclaration" ||
      node.type === "ExportAllDeclaration" ||
      node.type === "ExportNamedDeclaration"
    ) {
      const value = literalValue(node.source);
      if (value) specs.push(value);
    }
    if (node.type === "ImportExpression") {
      const value = literalValue(node.source);
      if (value) specs.push(value);
    }
  });
  return specs;
}

export function resolveSpecifier(fromFile: string, specifier: string): string {
  const strip = (value: string) => value.replace(/\.(tsx?|jsx?|mjs|cjs)$/, "");
  if (!specifier.startsWith(".")) return strip(specifier);
  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), specifier));
  return strip(resolved);
}

export function findBoundaryViolations(
  config: BoundaryConfig,
  files: { path: string; code: string }[],
): BoundaryViolation[] {
  const violations: BoundaryViolation[] = [];
  for (const file of files) {
    const specs = listImportSpecifiers(file.code);
    for (const rule of config.forbidden) {
      if (!new RegExp(rule.from.path).test(file.path)) continue;
      const to = new RegExp(rule.to.path);
      for (const specifier of specs) {
        const resolved = resolveSpecifier(file.path, specifier);
        if (to.test(resolved) || to.test(specifier)) {
          violations.push({ name: rule.name, file: file.path, specifier, resolved });
        }
      }
    }
  }
  return violations;
}
