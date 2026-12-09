import fs from "node:fs";
import path from "node:path";

const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "coverage",
  "build",
  ".next",
  ".turbo",
  ".rules-to-checks",
]);

export function toPosix(filePath: string): string {
  return filePath.split(path.sep).join("/");
}

/** Relative posix paths of files under root, skipping dependency and build dirs. */
export function walkFiles(root: string): string[] {
  const files: string[] = [];

  function visit(dir: string): void {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (SKIP_DIRS.has(entry.name)) continue;
      if (entry.isSymbolicLink()) continue;
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(abs);
        continue;
      }
      if (!entry.isFile()) continue;
      files.push(toPosix(path.relative(root, abs)));
    }
  }

  visit(root);
  files.sort();
  return files;
}
