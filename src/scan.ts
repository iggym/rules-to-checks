import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { InstructionKind, Rule } from "./types.js";
import { walkFiles } from "./walk.js";

const MAX_BYTES = 256_000;

const NORMATIVE =
  /\b(must|should|never|always|do not|don't|avoid|forbidden|banned|required to|throw if|delete the)\b/i;
const IMPERATIVE = /^(?:run|verify|keep|protect|cache|store)\b/i;
const COMMAND = /^(?:node|npm|npx|pnpm|yarn)\s+\S/;

export function ruleId(file: string, text: string): string {
  const hash = createHash("sha256")
    .update(file)
    .update("\0")
    .update(text.trim())
    .digest("hex")
    .slice(0, 8);
  return `r-${hash}`;
}

export function instructionKind(relPosix: string): InstructionKind | null {
  const base = path.posix.basename(relPosix);
  const lower = base.toLowerCase();
  if (lower === "agents.md" || lower === "agents.override.md") return "agents";
  if (lower === "claude.md") return "claude";
  if (base === ".cursorrules") return "cursorrules";
  if (relPosix.includes(".cursor/rules/") && /\.(md|mdc|markdown)$/i.test(base)) {
    return "cursor-rule";
  }
  if (lower === "copilot-instructions.md" && relPosix.includes(".github/")) return "copilot";
  const parts = relPosix.split("/");
  if (lower === "skill.md" && parts.includes("skills")) return "skill";
  return null;
}

interface Frontmatter {
  body: string;
  meta: Record<string, string>;
  bodyStartLine: number;
}

export function stripFrontmatter(raw: string): Frontmatter {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  if (!match) return { body: raw, meta: {}, bodyStartLine: 1 };
  const meta: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const pair = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (!pair) continue;
    meta[pair[1]] = pair[2].replace(/^["']|["']$/g, "").trim();
  }
  const bodyStartLine = match[0].split(/\r?\n/).length;
  return { body: raw.slice(match[0].length), meta, bodyStartLine };
}

function pushRule(
  rules: Rule[],
  input: {
    file: string;
    kind: InstructionKind;
    heading: string;
    line: number;
    text: string;
    description?: string;
    globs?: string;
  },
): void {
  const text = input.text.replace(/\s+/g, " ").trim();
  if (text.length < 12) return;
  const rule: Rule = {
    id: ruleId(input.file, text),
    text,
    heading: input.heading,
    file: input.file,
    kind: input.kind,
    line: input.line,
  };
  if (input.description) rule.description = input.description;
  if (input.globs) rule.globs = input.globs;
  rules.push(rule);
}

/**
 * Split an instruction file into rules.
 * Top-level bullets are rules. Indented bullets stay attached to the parent.
 * Paragraphs are rules only when they use normative language. Fenced code is ignored.
 */
export function splitInstructionFile(file: string, kind: InstructionKind, raw: string): Rule[] {
  const { body, meta, bodyStartLine } = stripFrontmatter(raw);
  const description = meta.description;
  const globs = meta.globs;
  const lines = body.split(/\r?\n/);
  const rules: Rule[] = [];
  let heading = "";
  let paragraph: string[] = [];
  let paragraphStart = 1;
  let list: { startLine: number; lines: string[] } | null = null;
  let inFence = false;
  let fenceLines: string[] = [];

  const shared = { file, kind, description, globs };

  function isRuleParagraph(text: string): boolean {
    const trimmed = text.trim();
    return NORMATIVE.test(trimmed) || IMPERATIVE.test(trimmed);
  }

  function flushParagraph(): void {
    if (paragraph.length === 0) return;
    const text = paragraph.join(" ");
    const line = paragraphStart;
    paragraph = [];
    if (!isRuleParagraph(text)) return;
    pushRule(rules, { ...shared, heading, line, text });
  }

  function flushList(): void {
    if (!list) return;
    const text = list.lines.join(" ");
    const line = list.startLine;
    list = null;
    pushRule(rules, { ...shared, heading, line, text });
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNo = bodyStartLine + i;
    if (/^```/.test(line.trim())) {
      if (!inFence) {
        inFence = true;
        fenceLines = [];
        continue;
      }
      inFence = false;
      const command = fenceLines.map((entry) => entry.trim()).find((entry) => COMMAND.test(entry));
      if (command && paragraph.length > 0) paragraph.push(command);
      fenceLines = [];
      flushParagraph();
      flushList();
      continue;
    }
    if (inFence) {
      fenceLines.push(line);
      continue;
    }

    const headingMatch = /^(#{1,6})\s+(.*)$/.exec(line);
    if (headingMatch) {
      flushParagraph();
      flushList();
      heading = headingMatch[2].trim();
      continue;
    }

    const item = /^(\s*)([-*+]|\d+\.)\s+(.*)$/.exec(line);
    if (item) {
      const indent = item[1].length;
      if (list && indent >= 2) {
        list.lines.push(item[3].trim());
        continue;
      }
      flushParagraph();
      flushList();
      list = { startLine: lineNo, lines: [item[3].trim()] };
      continue;
    }

    if (line.trim() === "") {
      let next = i + 1;
      while (next < lines.length && lines[next].trim() === "") next += 1;
      const fenceFollows = next < lines.length && /^```/.test(lines[next].trim());
      if (!(fenceFollows && paragraph.length > 0)) {
        flushParagraph();
        flushList();
      }
      continue;
    }

    if (list && /^\s+\S/.test(line)) {
      list.lines.push(line.trim());
      continue;
    }

    flushList();
    if (paragraph.length === 0) paragraphStart = lineNo;
    paragraph.push(line.trim());
  }

  flushParagraph();
  flushList();
  return rules;
}

export interface ScanResult {
  files: string[];
  rules: Rule[];
  warnings: string[];
}

export function scanTarget(target: string): ScanResult {
  const warnings: string[] = [];
  const files: string[] = [];
  const rules: Rule[] = [];

  for (const rel of walkFiles(target)) {
    const kind = instructionKind(rel);
    if (!kind) continue;
    const abs = path.join(target, rel);
    let stat: fs.Stats;
    try {
      stat = fs.statSync(abs);
    } catch {
      warnings.push(`Could not stat ${rel}`);
      continue;
    }
    if (stat.size > MAX_BYTES) {
      warnings.push(`Skipped ${rel} (${stat.size} bytes)`);
      continue;
    }
    const raw = fs.readFileSync(abs, "utf8");
    if (raw.includes("\0")) {
      warnings.push(`Skipped binary file ${rel}`);
      continue;
    }
    files.push(rel);
    rules.push(...splitInstructionFile(rel, kind, raw));
  }

  rules.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.id.localeCompare(b.id));
  return { files, rules, warnings };
}
