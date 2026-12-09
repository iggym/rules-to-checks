import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyHeuristic, classifyRules } from "../src/classify.js";
import { extractCheck } from "../src/extract.js";
import { scanTarget } from "../src/scan.js";
import type { Rule } from "../src/types.js";
import { fixtureRoot, rule } from "./helpers.js";

function bySnippet(rules: Rule[], snippet: string): Rule {
  const found = rules.filter((item) => item.text.includes(snippet));
  assert.equal(found.length, 1, snippet);
  return found[0];
}

describe("classify", () => {
  const rules = scanTarget(fixtureRoot).rules;

  it("picks the most deterministic layer for each fixture rule", () => {
    const expected: Array<[string, string]> = [
      ["must not import from `src/server`", "static-analysis"],
      ["must not import from `src/ui`", "static-analysis"],
      ["Never import from `src/legacy`", "static-analysis"],
      ["Do not call `legacyFetch`", "static-analysis"],
      ["Do not call `eval`", "static-analysis"],
      ["Delete the legacy `OldClient`", "codebase-shape"],
      ["TypeScript `any` type", "codebase-shape"],
      ["integration test", "tests"],
      ["throw if `amount` is negative", "runtime"],
      ["OpenTelemetry trace", "runtime"],
      ["prefer the wording", "judgment"],
      ["needs judgment", "judgment"],
      ["console.log", "static-analysis"],
      ["left-pad", "static-analysis"],
      ["src/workers", "static-analysis"],
      ["execSync", "static-analysis"],
      ["human reviewers", "judgment"],
      ["Naming taste", "judgment"],
    ];
    assert.equal(expected.length, rules.length);
    for (const [snippet, layer] of expected) {
      const item = bySnippet(rules, snippet);
      const classification = classifyHeuristic(item);
      assert.equal(classification.layer, layer, snippet);
      assert.equal(classification.method, "heuristic");
      assert.ok(classification.reason.length > 20, snippet);
      assert.ok(classification.confidence > 0.6, `${snippet} confidence ${classification.confidence}`);
    }
  });

  it("breaks ties toward the more deterministic layer", () => {
    const mixed = rule(
      "Never use the TypeScript `any` type, and behavior changes need an integration test.",
    );
    assert.equal(classifyHeuristic(mixed).layer, "codebase-shape");
  });

  it("keeps a banned call in code review as static analysis", () => {
    const review = rule("During code review, do not call `eval`.");
    assert.equal(classifyHeuristic(review).layer, "static-analysis");
  });

  it("leaves a vague rule as low-confidence judgment", () => {
    const vague = classifyHeuristic(rule("Write nice code."));
    assert.equal(vague.layer, "judgment");
    assert.ok(vague.confidence < 0.5);
  });

  it("mechanizes every non-gap fixture rule and leaves judgment alone", () => {
    for (const item of rules) {
      const classification = classifyHeuristic(item);
      const check = extractCheck(item, classification.layer);
      if (item.text.includes("OpenTelemetry")) {
        assert.equal(classification.layer, "runtime");
        assert.equal(check, null);
        continue;
      }
      if (classification.layer === "judgment") assert.equal(check, null, item.text);
      else assert.ok(check, item.text);
    }
  });

  it("uses the model when a key is set and falls back per invalid row", async () => {
    const sample = rules.slice(0, 3);
    let calls = 0;
    const result = await classifyRules(sample, {
      env: { RTC_LLM_API_KEY: "test-key", RTC_LLM_MODEL: "fake-model" },
      chunkSize: 2,
      fetchImpl: async (_url, init) => {
        calls += 1;
        const body = JSON.parse(String(init?.body)) as {
          messages: Array<{ content: string }>;
          response_format?: unknown;
        };
        assert.equal(body.response_format && true, true);
        const payload = JSON.parse(body.messages[1].content) as { rules: Array<{ id: string }> };
        const classifications = payload.rules.slice(calls === 1 ? 1 : 0).map((item) => ({
          id: item.id,
          layer: "prompt",
          reason: "The model kept this as a prompt.",
          confidence: "0.66",
        }));
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ classifications }) } }] }), {
          status: 200,
        });
      },
    });
    assert.equal(calls, 2);
    assert.equal(result.provider, "llm");
    assert.equal(result.model, "fake-model");
    assert.equal(result.classifications.filter((item) => item.method === "llm").length, 2);
    assert.equal(result.classifications.filter((item) => item.method === "heuristic").length, 1);
    assert.match(result.warnings.join(" "), /fallback/i);
    const llm = result.classifications.find((item) => item.method === "llm");
    assert.equal(llm?.layer, "judgment");
    assert.equal(llm?.confidence, 0.66);
  });

  it("retries without response_format after a 400", async () => {
    let calls = 0;
    const result = await classifyRules([rule("Write nice code.")], {
      env: { OPENAI_API_KEY: "test-key", OPENAI_BASE_URL: "https://example.test/v1" },
      fetchImpl: async (url, init) => {
        calls += 1;
        assert.match(String(url), /example\.test\/v1\/chat\/completions$/);
        const body = JSON.parse(String(init?.body)) as { response_format?: unknown };
        if (calls === 1) {
          assert.ok(body.response_format);
          return new Response("unsupported", { status: 400 });
        }
        assert.equal(body.response_format, undefined);
        const id = rule("Write nice code.").id;
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ classifications: [{ id, layer: "judgment", reason: "Still a prompt.", confidence: 0.5 }] }) } }],
          }),
          { status: 200 },
        );
      },
    });
    assert.equal(calls, 2);
    assert.equal(result.classifications[0].method, "llm");
  });

  it("falls back to the heuristic when the model request fails", async () => {
    const result = await classifyRules([rule("Do not call `eval`.")], {
      env: { RTC_LLM_API_KEY: "secret-key" },
      fetchImpl: async () => new Response("nope", { status: 500 }),
    });
    assert.equal(result.provider, "heuristic");
    assert.equal(result.classifications[0].layer, "static-analysis");
    assert.match(result.warnings.join(" "), /HTTP 500/);
    assert.equal(result.warnings.join(" ").includes("secret-key"), false);
  });

  it("does not call the network in offline mode", async () => {
    let calls = 0;
    const result = await classifyRules([rule("Do not call `eval`.")], {
      offline: true,
      env: { RTC_LLM_API_KEY: "secret-key" },
      fetchImpl: async () => {
        calls += 1;
        throw new Error("network");
      },
    });
    assert.equal(calls, 0);
    assert.equal(result.provider, "heuristic");
    assert.match(result.warnings.join(" "), /Offline/);
  });
});
