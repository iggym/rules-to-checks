import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findBoundaryViolations, resolveSpecifier } from "../src/boundaries.js";

const config = {
  forbidden: [
    {
      name: "ui-server",
      comment: "ui stays out of server",
      severity: "error" as const,
      from: { path: "^src/ui(/|$)" },
      to: { path: "^src/server(/|$)" },
    },
  ],
};

describe("boundaries", () => {
  it("resolves relative specifiers and leaves bare ones alone", () => {
    assert.equal(resolveSpecifier("src/ui/module.fail.ts", "../server/module"), "src/server/module");
    assert.equal(resolveSpecifier("src/app.ts", "left-pad"), "left-pad");
  });

  it("flags a crossing import and allows a sibling module", () => {
    const bad = findBoundaryViolations(config, [
      {
        path: "src/ui/module.fail.ts",
        code: 'import { value } from "../server/module";\nexport const used = value;\n',
      },
    ]);
    assert.equal(bad.length, 1);
    assert.equal(bad[0].name, "ui-server");
    assert.equal(bad[0].resolved, "src/server/module");

    const good = findBoundaryViolations(config, [
      {
        path: "src/ui/ok.ts",
        code: 'import { value } from "../api/client";\nexport const used = value;\n',
      },
    ]);
    assert.equal(good.length, 0);
  });
});
