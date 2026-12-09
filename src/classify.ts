import type { Classification, Layer, Rule } from "./types.js";
import { isLayer, LAYERS } from "./types.js";
import { plainText } from "./text.js";

interface Signal {
  layer: Layer;
  weight: number;
  pattern: RegExp;
  reason: string;
}

/**
 * Higher weight wins. Equal weight breaks toward the earlier layer in LAYERS,
 * which is the more deterministic mechanism.
 */
const SIGNALS: Signal[] = [
  {
    layer: "codebase-shape",
    weight: 5,
    pattern: /delete\s+the\s+legacy\b/i,
    reason: "Deleting the legacy API removes the wrong pattern, so agents cannot copy it.",
  },
  {
    layer: "codebase-shape",
    weight: 5,
    pattern: /rename\s+`[^`]+`\s+to\s+`[^`]+`|\bcodemod\b/i,
    reason: "A codemod rewrites the tree so the old name is gone, instead of asking the agent to remember a rename.",
  },
  {
    layer: "codebase-shape",
    weight: 5,
    pattern: /`any`|unrepresentable|illegal states?/i,
    reason: "The type system can make this state unrepresentable, which is stronger than a prompt.",
  },
  {
    layer: "codebase-shape",
    weight: 5,
    pattern: /\b(?:no|without)\b[\s\S]{0,180}?\b(?:package\.json|node_modules|typescript|webpack|build\/transpile|node build)\b/i,
    reason: "Banning a toolchain file or a build step is a property of the tree, not a prompt.",
  },
  {
    layer: "codebase-shape",
    weight: 5,
    pattern: /single self-contained file/i,
    reason: "A single-file layout is a shape the repo can check by listing files.",
  },
  {
    layer: "static-analysis",
    weight: 5,
    pattern: /must not import from|never import from|do not import from|don't import from/i,
    reason: "Import constraints are a lint or dependency-boundary check, not something an agent should re-decide.",
  },
  {
    layer: "static-analysis",
    weight: 5,
    pattern: /(?:never|do not|don't|must not)\s+(?:add|install|depend on)\s+(?:the\s+)?package\b/i,
    reason: "A banned dependency is an import restriction the linter can reject on every build.",
  },
  {
    layer: "static-analysis",
    weight: 5,
    pattern: /(?:do not|don't|never|must not)\s+(?:call|use|invoke)\s+`[^`]+`|\bconsole\.log\b/i,
    reason: "A banned call or API is a lint rule. The agent should not be trusted to remember it.",
  },
  {
    layer: "static-analysis",
    weight: 5,
    pattern: /\bno\s+`@[^`\s]+\/[^`\s]+`/i,
    reason: "Naming a package the code must not use is an import restriction the linter can enforce.",
  },
  {
    layer: "static-analysis",
    weight: 2,
    pattern: /\blint rule\b/i,
    reason: "The rule talks about a lint check, which is static analysis when that is the strongest mechanism.",
  },
  {
    layer: "tests",
    weight: 5,
    pattern: /\b(?:integration|end-to-end|e2e|snapshot|property-based|property)\s+tests?\b/i,
    reason: "This asks for an example of behavior. A test checks that; a prompt only hopes for it.",
  },
  {
    layer: "tests",
    weight: 5,
    pattern: /\bnever\s+send\b|\bclient-side\b|\bverification suite\b|\bafter every edit\b/i,
    reason: "This is behavior a test can show: what is sent, where code runs, or which suite must pass.",
  },
  {
    layer: "runtime",
    weight: 5,
    pattern: /\b(?:at runtime|invariant|throw if|in production|opentelemetry|latency budget)\b/i,
    reason: "This asks for a check while the program is running: an assertion, an invariant, or a production trace.",
  },
  {
    layer: "runtime",
    weight: 5,
    pattern: /<\s*\d+\s*ms\b|max-age\s*=\s*\d+/i,
    reason: "A latency budget or a cache lifetime is a runtime constraint, not a prompt.",
  },
  {
    layer: "judgment",
    weight: 6,
    pattern: /prefer the wording|naming taste|human reviewers|no tool can|tone is not/i,
    reason: "Tone, naming taste, or an explicit judgment call is not decidable by types, lint, tests, or runtime checks.",
  },
  {
    layer: "judgment",
    weight: 6,
    pattern: /needs judgment/i,
    reason: "The rule says the call needs judgment, so it stays a prompt and should be eval'd.",
  },
  {
    layer: "judgment",
    weight: 4,
    pattern: /\bcode review\b/i,
    reason: "Review judgment stays a prompt when no tool can make the call.",
  },
  {
    layer: "judgment",
    weight: 3,
    pattern: /\b(?:TLA\+|Lean|Coq|Z3|proof assistant)\b/,
    reason: "A proof could enforce this, but this prototype does not emit prover artifacts. Eval it until one exists.",
  },
];

const DETERMINISM = new Map<Layer, number>(LAYERS.map((layer, index) => [layer, index]));

export function classifyHeuristic(rule: Rule): Classification {
  const text = plainText(`${rule.heading}\n${rule.text}`);
  const hits = SIGNALS.filter((signal) => signal.pattern.test(text));
  if (hits.length === 0) {
    return {
      ruleId: rule.id,
      layer: "judgment",
      reason: "Nothing in the rule maps to a type, lint or boundary check, test, or runtime assertion. Keep it as a prompt and eval it.",
      confidence: 0.4,
      method: "heuristic",
    };
  }

  const byLayer = new Map<Layer, { weight: number; reason: string; reasonWeight: number }>();
  for (const hit of hits) {
    const current = byLayer.get(hit.layer) ?? { weight: 0, reason: hit.reason, reasonWeight: -1 };
    current.weight += hit.weight;
    if (hit.weight > current.reasonWeight) {
      current.reason = hit.reason;
      current.reasonWeight = hit.weight;
    }
    byLayer.set(hit.layer, current);
  }

  const ranked = [...byLayer.entries()].sort((a, b) => {
    if (b[1].weight !== a[1].weight) return b[1].weight - a[1].weight;
    return (DETERMINISM.get(a[0]) ?? 99) - (DETERMINISM.get(b[0]) ?? 99);
  });
  const [layer, info] = ranked[0];
  return {
    ruleId: rule.id,
    layer,
    reason: info.reason,
    confidence: Math.min(0.93, 0.48 + Math.min(info.weight, 8) * 0.06),
    method: "heuristic",
  };
}

const LAYER_ALIASES: Record<string, Layer> = {
  "codebase-shape": "codebase-shape",
  codebase: "codebase-shape",
  types: "codebase-shape",
  type: "codebase-shape",
  "static-analysis": "static-analysis",
  static: "static-analysis",
  lint: "static-analysis",
  tests: "tests",
  test: "tests",
  runtime: "runtime",
  judgment: "judgment",
  "judgment-only": "judgment",
  prompt: "judgment",
};

export interface ProviderHit {
  id: string;
  layer: Layer;
  reason: string;
  confidence: number;
}

/** Plug in another model by implementing this and passing it to classifyRules. */
export interface ClassifierProvider {
  readonly id: string;
  readonly model: string | null;
  classify(rules: Rule[]): Promise<ProviderHit[]>;
}

export interface ClassifyResult {
  provider: string;
  model: string | null;
  warnings: string[];
  classifications: Classification[];
}

export interface ClassifyOptions {
  offline?: boolean;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  provider?: ClassifierProvider;
  chunkSize?: number;
}

const SYSTEM_PROMPT = `You classify repository instruction rules by the most deterministic mechanism that could enforce them. Pick the earliest layer that can decide the rule without an agent:

1. codebase-shape — types that make illegal states unrepresentable, deleting legacy APIs, codemods
2. static-analysis — lint, banned APIs, import boundaries, dependency rules
3. tests — integration, end-to-end, snapshot, or property tests
4. runtime — assertions, invariants, production checks
5. judgment — tone, naming taste, review judgment, anything no tool above can decide

Return JSON only:
{"classifications":[{"id":"...","layer":"static-analysis","reason":"one sentence","confidence":0.8}]}
confidence is a number from 0 to 1. Use only the layer names above. Classify every id.`;

function normalizeConfidence(value: unknown): number | null {
  const numeric = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(numeric)) return null;
  const scaled = numeric > 1 && numeric <= 100 ? numeric / 100 : numeric;
  if (scaled < 0 || scaled > 1) return null;
  return scaled;
}

function messageText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && "text" in part) return String((part as { text: unknown }).text);
      return "";
    })
    .join("");
}

function parseHits(payload: unknown): ProviderHit[] {
  const list = Array.isArray(payload)
    ? payload
    : payload && typeof payload === "object" && "classifications" in payload
      ? (payload as { classifications: unknown }).classifications
      : [];
  if (!Array.isArray(list)) return [];
  const hits: ProviderHit[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const id = typeof record.id === "string" ? record.id : "";
    const rawLayer = typeof record.layer === "string" ? record.layer.trim().toLowerCase() : "";
    const layer = LAYER_ALIASES[rawLayer];
    const confidence = normalizeConfidence(record.confidence);
    const reason = typeof record.reason === "string" ? record.reason.trim() : "";
    if (!id || !layer || !isLayer(layer) || confidence === null || !reason) continue;
    hits.push({ id, layer, reason, confidence });
  }
  return hits;
}

function parseModelJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(trimmed);
}

export interface OpenAIProviderOptions {
  apiKey: string;
  baseUrl: string;
  model: string;
  fetchImpl?: typeof fetch;
  chunkSize?: number;
}

export function createOpenAIProvider(options: OpenAIProviderOptions): ClassifierProvider {
  const fetchImpl = options.fetchImpl ?? fetch;
  const chunkSize = options.chunkSize ?? 12;
  const baseUrl = options.baseUrl.replace(/\/$/, "");

  return {
    id: "llm",
    model: options.model,
    async classify(rules) {
      const hits: ProviderHit[] = [];
      for (let index = 0; index < rules.length; index += chunkSize) {
        const chunk = rules.slice(index, index + chunkSize);
        hits.push(...(await classifyChunk(chunk)));
      }
      return hits;
    },
  };

  async function classifyChunk(chunk: Rule[]): Promise<ProviderHit[]> {
    let response = await post(chunk, true);
    if (response.status === 400) response = await post(chunk, false);
    if (!response.ok) {
      const body = (await response.text()).slice(0, 200);
      throw new Error(`LLM HTTP ${response.status}: ${body}`);
    }
    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const text = messageText(json.choices?.[0]?.message?.content);
    return parseHits(parseModelJson(text));
  }

  function post(chunk: Rule[], responseFormat: boolean): Promise<Response> {
    const body: Record<string, unknown> = {
      model: options.model,
      temperature: 0,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: JSON.stringify({
            rules: chunk.map((rule) => ({
              id: rule.id,
              heading: rule.heading,
              text: rule.text.slice(0, 1500),
            })),
          }),
        },
      ],
    };
    if (responseFormat) body.response_format = { type: "json_object" };
    return fetchImpl(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
  }
}

export function providerFromEnv(
  env: Record<string, string | undefined>,
  fetchImpl?: typeof fetch,
  chunkSize?: number,
): ClassifierProvider | null {
  const apiKey = env.RTC_LLM_API_KEY || env.OPENAI_API_KEY;
  if (!apiKey) return null;
  return createOpenAIProvider({
    apiKey,
    baseUrl: env.RTC_LLM_BASE_URL || env.OPENAI_BASE_URL || "https://api.openai.com/v1",
    model: env.RTC_LLM_MODEL || env.OPENAI_MODEL || "gpt-4o-mini",
    fetchImpl,
    chunkSize,
  });
}

function redact(text: string, secret: string | undefined): string {
  if (!secret || secret.length < 4) return text;
  return text.split(secret).join("[redacted]");
}

export async function classifyRules(rules: Rule[], options: ClassifyOptions = {}): Promise<ClassifyResult> {
  const env = options.env ?? process.env;
  const warnings: string[] = [];
  const heuristic = new Map(rules.map((rule) => [rule.id, classifyHeuristic(rule)]));
  const offline = options.offline === true;

  let provider = options.provider;
  if (offline) provider = undefined;
  if (!provider && !offline) {
    provider = providerFromEnv(env, options.fetchImpl, options.chunkSize) ?? undefined;
  }

  if (!provider) {
    warnings.push(
      offline
        ? "Offline mode. Used the heuristic classifier."
        : "No RTC_LLM_API_KEY or OPENAI_API_KEY set. Used the heuristic classifier.",
    );
    return {
      provider: "heuristic",
      model: null,
      warnings,
      classifications: rules.map((rule) => heuristic.get(rule.id)!),
    };
  }

  let hits: ProviderHit[] = [];
  try {
    hits = await provider.classify(rules);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const secret = env.RTC_LLM_API_KEY || env.OPENAI_API_KEY;
    warnings.push(`LLM classification failed (${redact(message, secret)}). Used the heuristic classifier.`);
    return {
      provider: "heuristic",
      model: null,
      warnings,
      classifications: rules.map((rule) => heuristic.get(rule.id)!),
    };
  }

  const byId = new Map(hits.map((hit) => [hit.id, hit]));
  const classifications: Classification[] = [];
  const fallbacks: string[] = [];
  for (const rule of rules) {
    const hit = byId.get(rule.id);
    if (!hit) {
      fallbacks.push(rule.id);
      classifications.push(heuristic.get(rule.id)!);
      continue;
    }
    classifications.push({
      ruleId: rule.id,
      layer: hit.layer,
      reason: hit.reason,
      confidence: hit.confidence,
      method: "llm",
    });
  }
  if (fallbacks.length > 0) {
    warnings.push(`Heuristic fallback for ${fallbacks.length} rule(s) the model skipped or labeled invalid: ${fallbacks.join(", ")}.`);
  }
  return {
    provider: provider.id,
    model: provider.model,
    warnings,
    classifications,
  };
}
