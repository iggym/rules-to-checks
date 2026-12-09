/**
 * Builds the README SVG pair set. One visual idea: a dashed suggestion
 * becomes a solid check. Run: node scripts/build-readme-assets.mjs
 */
import fs from "node:fs";
import path from "node:path";

const outDir = path.resolve("assets");
fs.mkdirSync(outDir, { recursive: true });

const themes = {
  dark: {
    bg: "#0D1117",
    panel: "#161B22",
    text: "#E6EDF3",
    muted: "#8B949E",
    line: "#30363D",
    shape: "#A78BFA",
    static: "#38BDF8",
    tests: "#34D399",
    runtime: "#FBBF24",
    judgment: "#FB7185",
    gap: "#94A3B8",
    fail: "#F85149",
  },
  light: {
    bg: "#FFFFFF",
    panel: "#F6F8FA",
    text: "#1F2328",
    muted: "#59636E",
    line: "#D0D7DE",
    shape: "#6D28D9",
    static: "#0369A1",
    tests: "#047857",
    runtime: "#B45309",
    judgment: "#BE123C",
    gap: "#64748B",
    fail: "#CF222E",
  },
};

const sans = "Inter, Segoe UI, Helvetica, Arial, sans-serif";
const mono = "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

function esc(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function svg(width, height, body) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">
<style>@media (prefers-reduced-motion: reduce) { animate { display: none; } }</style>
${body}
</svg>
`;
}

function stripe(width, t) {
  const colors = [t.shape, t.static, t.tests, t.runtime, t.judgment];
  const w = width / colors.length;
  return colors
    .map((color, i) => `<rect x="${i * w}" y="0" width="${w}" height="6" fill="${color}"/>`)
    .join("");
}

function chip(x, y, label, color) {
  const w = Math.max(64, label.length * 8.2 + 20);
  return `<g>
    <rect x="${x}" y="${y}" width="${w}" height="26" rx="13" fill="${color}" fill-opacity="0.16" stroke="${color}" stroke-width="1"/>
    <text x="${x + w / 2}" y="${y + 18}" text-anchor="middle" fill="${color}" font-family="${sans}" font-size="14" font-weight="650">${esc(label)}</text>
  </g>`;
}

function hero(t) {
  const rules = [
    ["static", "ui not server"],
    ["static", "no src/legacy"],
    ["shape", "delete OldClient"],
    ["judgment", "tone of the copy"],
  ];
  const checks = [
    ["static", "import boundary", "src/ui → src/server", false],
    ["static", "no-restricted-imports", "src/legacy", false],
    ["shape", "custom rule", "ban identifier OldClient", false],
    ["judgment", "with / without eval", "same task, rule on or off", true],
  ];
  const leftRows = rules
    .map(([key, label], i) => {
      const y = 118 + i * 68;
      const name = key === "shape" ? "shape" : key;
      const chipW = Math.max(64, name.length * 8.2 + 20);
      return `<g>
        <rect x="48" y="${y}" width="328" height="56" rx="10" fill="${t.bg}" stroke="${t.line}"/>
        ${chip(60, y + 15, name, t[key])}
        <text x="${72 + chipW}" y="${y + 34}" fill="${t.text}" font-family="${mono}" font-size="15">${esc(label)}</text>
      </g>`;
    })
    .join("");
  const rightRows = checks
    .map(([key, title, detail, dashed], i) => {
      const y = 78 + i * 86;
      const dash = dashed ? `stroke-dasharray="6 4"` : "";
      return `<g>
        <rect x="590" y="${y}" width="330" height="74" rx="12" fill="${t.panel}" stroke="${t[key]}" stroke-width="1.75" ${dash}/>
        <rect x="606" y="${y + 16}" width="8" height="42" rx="4" fill="${t[key]}"/>
        <text x="628" y="${y + 32}" fill="${t.text}" font-family="${sans}" font-size="16" font-weight="650">${esc(title)}</text>
        <text x="628" y="${y + 54}" fill="${t.muted}" font-family="${mono}" font-size="14">${esc(detail)}</text>
      </g>`;
    })
    .join("");
  return svg(
    960,
    520,
    `${stripe(960, t)}
    <rect x="0" y="6" width="960" height="514" fill="${t.bg}"/>
    <rect x="32" y="28" width="360" height="420" rx="18" fill="${t.panel}" stroke="${t.muted}" stroke-width="1.5" stroke-dasharray="7 5"/>
    <text x="52" y="68" fill="${t.text}" font-family="${sans}" font-size="22" font-weight="700">AGENTS.md</text>
    <text x="52" y="94" fill="${t.muted}" font-family="${sans}" font-size="15">a suggestion box</text>
    ${leftRows}
    <line x1="420" y1="230" x2="500" y2="230" stroke="${t.tests}" stroke-width="2" stroke-dasharray="6 5">
      <animate attributeName="stroke-dashoffset" from="0" to="-22" dur="1.2s" repeatCount="indefinite"/>
    </line>
    <polygon points="500,222 516,230 500,238" fill="${t.tests}"/>
    <rect x="430" y="196" width="56" height="26" rx="13" fill="${t.tests}"/>
    <text x="458" y="214" text-anchor="middle" fill="${t.bg}" font-family="${mono}" font-size="14" font-weight="700">rtc</text>
    <text x="458" y="270" text-anchor="middle" fill="${t.muted}" font-family="${sans}" font-size="14">fails the build</text>
    ${rightRows}
    <text x="36" y="492" fill="${t.muted}" font-family="${sans}" font-size="15">Solid cards fail the build. The dashed card stays a prompt, and it is eval'd.</text>`,
  );
}

function beforeAfter(t) {
  return svg(
    960,
    420,
    `${stripe(960, t)}
    <rect x="0" y="6" width="960" height="414" fill="${t.bg}"/>
    <rect x="28" y="32" width="420" height="360" rx="18" fill="${t.panel}" stroke="${t.muted}" stroke-width="1.5" stroke-dasharray="7 5"/>
    <text x="52" y="72" fill="${t.judgment}" font-family="${sans}" font-size="14" font-weight="700">BEFORE</text>
    <text x="52" y="104" fill="${t.text}" font-family="${sans}" font-size="26" font-weight="700">Prompt rule</text>
    <text x="52" y="156" fill="${t.text}" font-family="${mono}" font-size="16">src/ui must not import</text>
    <text x="52" y="180" fill="${t.text}" font-family="${mono}" font-size="16">from src/server</text>
    <rect x="52" y="214" width="250" height="28" rx="8" fill="${t.judgment}" fill-opacity="0.14"/>
    <text x="64" y="233" fill="${t.judgment}" font-family="${sans}" font-size="14">costs tokens every turn</text>
    <rect x="52" y="254" width="280" height="28" rx="8" fill="${t.gap}" fill-opacity="0.16"/>
    <text x="64" y="273" fill="${t.gap}" font-family="${sans}" font-size="14">nothing fails if it is ignored</text>
    <text x="52" y="340" fill="${t.muted}" font-family="${sans}" font-size="15">The agent can forget it.</text>
    <text x="52" y="364" fill="${t.muted}" font-family="${sans}" font-size="15">The build still goes green.</text>
    <line x1="468" y1="200" x2="512" y2="200" stroke="${t.tests}" stroke-width="2"/>
    <polygon points="512,192 528,200 512,208" fill="${t.tests}"/>
    <rect x="548" y="32" width="384" height="360" rx="18" fill="${t.panel}" stroke="${t.static}" stroke-width="2"/>
    <text x="572" y="72" fill="${t.tests}" font-family="${sans}" font-size="14" font-weight="700">AFTER</text>
    <text x="572" y="104" fill="${t.text}" font-family="${sans}" font-size="26" font-weight="700">Enforced check</text>
    <text x="572" y="148" fill="${t.static}" font-family="${sans}" font-size="16" font-weight="650">dependency-cruiser</text>
    <text x="572" y="180" fill="${t.text}" font-family="${mono}" font-size="15">from.path  ^src/ui</text>
    <text x="572" y="204" fill="${t.text}" font-family="${mono}" font-size="15">to.path    ^src/server</text>
    <rect x="572" y="232" width="320" height="64" rx="10" fill="${t.bg}" stroke="${t.fail}"/>
    <text x="588" y="258" fill="${t.fail}" font-family="${mono}" font-size="15" font-weight="700">✗  src/ui/widget.fail.ts</text>
    <text x="588" y="280" fill="${t.muted}" font-family="${sans}" font-size="14">the failing example is rejected</text>
    <text x="572" y="340" fill="${t.muted}" font-family="${sans}" font-size="15">The repo fails the build</text>
    <text x="572" y="364" fill="${t.muted}" font-family="${sans}" font-size="15">whether or not the agent remembers.</text>`,
  );
}

function ladder(t) {
  const rows = [
    ["codebase-shape", t.shape, false, "ban any · delete OldClient · forbid package.json"],
    ["static-analysis", t.static, false, "ESLint bans · import boundaries"],
    ["tests", t.tests, false, "a missing integration test fails"],
    ["runtime", t.runtime, false, "throw if amount is negative"],
    ["judgment", t.judgment, true, "no check · with/without eval"],
  ];
  const bars = rows
    .map(([name, color, dashed, detail], i) => {
      const y = 78 + i * 72;
      const dash = dashed ? `stroke-dasharray="7 5"` : "";
      return `<g>
        <rect x="36" y="${y}" width="888" height="60" rx="12" fill="${color}" fill-opacity="${dashed ? 0.08 : 0.14}" stroke="${color}" stroke-width="1.75" ${dash}/>
        <circle cx="64" cy="${y + 30}" r="8" fill="${color}"/>
        <text x="86" y="${y + 26}" fill="${t.text}" font-family="${mono}" font-size="16" font-weight="650">${esc(name)}</text>
        <text x="86" y="${y + 46}" fill="${t.muted}" font-family="${sans}" font-size="14">${esc(detail)}</text>
      </g>`;
    })
    .join("");
  return svg(
    960,
    520,
    `${stripe(960, t)}
    <rect x="0" y="6" width="960" height="514" fill="${t.bg}"/>
    <text x="36" y="48" fill="${t.text}" font-family="${sans}" font-size="22" font-weight="700">Most deterministic at the top</text>
    ${bars}
    <rect x="36" y="444" width="888" height="52" rx="12" fill="url(#hatch)" stroke="${t.gap}" stroke-dasharray="4 3"/>
    <text x="56" y="476" fill="${t.text}" font-family="${sans}" font-size="15">Not mechanized · the OpenTelemetry trace in the sample. Classified, and no check invented.</text>
    <defs>
      <pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse">
        <rect width="8" height="8" fill="${t.panel}"/>
        <path d="M0 8 L8 0" stroke="${t.gap}" stroke-width="1"/>
      </pattern>
    </defs>`,
  );
}

function pipeline(t) {
  const nodes = [
    [36, 70, 150, "scan", t.shape, "files → rules"],
    [230, 70, 170, "classify", t.static, "layer + reason"],
    [450, 28, 160, "generate", t.tests, "checks + example"],
    [450, 150, 160, "eval", t.judgment, "with / without"],
    [660, 70, 120, "prove", t.runtime, "example fails"],
    [820, 70, 108, "report", t.gap, "code vs prompt"],
  ];
  const boxes = nodes
    .map(([x, y, w, title, color, sub]) => {
      const dash = title === "eval" ? `stroke-dasharray="6 4"` : "";
      return `<g>
        <rect x="${x}" y="${y}" width="${w}" height="72" rx="12" fill="${t.panel}" stroke="${color}" stroke-width="2" ${dash}/>
        <text x="${x + 16}" y="${y + 32}" fill="${t.text}" font-family="${sans}" font-size="16" font-weight="700">${esc(title)}</text>
        <text x="${x + 16}" y="${y + 54}" fill="${color}" font-family="${sans}" font-size="13">${esc(sub)}</text>
      </g>`;
    })
    .join("");
  return svg(
    960,
    280,
    `${stripe(960, t)}
    <rect x="0" y="6" width="960" height="274" fill="${t.bg}"/>
    <line x1="186" y1="106" x2="230" y2="106" stroke="${t.line}" stroke-width="2"/>
    <line x1="400" y1="96" x2="450" y2="64" stroke="${t.line}" stroke-width="2"/>
    <line x1="400" y1="116" x2="450" y2="186" stroke="${t.line}" stroke-width="2"/>
    <line x1="610" y1="64" x2="660" y2="96" stroke="${t.line}" stroke-width="2"/>
    <line x1="610" y1="186" x2="660" y2="120" stroke="${t.line}" stroke-width="2"/>
    <line x1="780" y1="106" x2="820" y2="106" stroke="${t.line}" stroke-width="2"/>
    ${boxes}
    <text x="36" y="258" fill="${t.muted}" font-family="${sans}" font-size="14">Generate writes the check. Prove runs the failing example. Eval is only for judgment.</text>`,
  );
}

function reportCard(t) {
  const total = 880;
  const checkW = Math.round(total * 0.722);
  const promptW = Math.round(total * 0.222);
  const gapW = total - checkW - promptW;
  const layers = [
    ["codebase-shape", 2, t.shape],
    ["static-analysis", 9, t.static],
    ["tests", 1, t.tests],
    ["runtime", 2, t.runtime],
    ["judgment", 4, t.judgment],
  ];
  const minis = layers
    .map(([name, count, color], i) => {
      const y = 248 + i * 28;
      const w = Math.round((count / 18) * 420);
      return `<text x="48" y="${y + 16}" fill="${t.muted}" font-family="${mono}" font-size="13">${esc(name)}</text>
        <rect x="250" y="${y + 4}" width="420" height="14" rx="7" fill="${t.line}"/>
        <rect x="250" y="${y + 4}" width="${w}" height="14" rx="7" fill="${color}"/>
        <text x="682" y="${y + 16}" fill="${t.text}" font-family="${mono}" font-size="13">${count}</text>`;
    })
    .join("");
  return svg(
    960,
    430,
    `${stripe(960, t)}
    <rect x="0" y="6" width="960" height="424" fill="${t.bg}"/>
    <text x="40" y="52" fill="${t.muted}" font-family="${sans}" font-size="14">fixtures/sample-repo · 6 instruction files · 18 rules</text>
    <text x="40" y="98" fill="${t.text}" font-family="${sans}" font-size="42" font-weight="760">72.2%</text>
    <text x="210" y="98" fill="${t.muted}" font-family="${sans}" font-size="18">enforced by a generated check</text>
    <rect x="40" y="124" width="${total}" height="28" rx="8" fill="${t.line}"/>
    <rect x="40" y="124" width="${checkW}" height="28" fill="${t.tests}"/>
    <rect x="${40 + checkW}" y="124" width="${promptW}" height="28" fill="${t.judgment}"/>
    <rect x="${40 + checkW + promptW}" y="124" width="${gapW}" height="28" rx="0" fill="${t.gap}"/>
    <rect x="${40 + total - 8}" y="124" width="8" height="28" fill="${t.gap}"/>
    <text x="40" y="180" fill="${t.tests}" font-family="${sans}" font-size="15">13 checks · 72.2%</text>
    <text x="230" y="180" fill="${t.judgment}" font-family="${sans}" font-size="15">4 prompts · 22.2%</text>
    <text x="430" y="180" fill="${t.gap}" font-family="${sans}" font-size="15">1 gap · 5.6%</text>
    <text x="640" y="180" fill="${t.fail}" font-family="${sans}" font-size="15" font-weight="700">13/13 examples rejected</text>
    <text x="40" y="220" fill="${t.text}" font-family="${sans}" font-size="16" font-weight="650">By layer</text>
    ${minis}`,
  );
}

function terminal(t) {
  const lines = [
    { text: "$ npx rtc run fixtures/sample-repo --out .rules-to-checks --offline", color: t.tests, size: 15 },
    { text: "", color: t.text, size: 15 },
    { text: "# rules-to-checks report", color: t.text, size: 16 },
    { text: "Target: fixtures/sample-repo", color: t.muted, size: 15 },
    { text: "Instruction files: 6    Rules: 18    Classifier: heuristic", color: t.muted, size: 15 },
    { text: "", color: t.text, size: 15 },
    { text: "codebase-shape      2     11.1%", color: t.shape, size: 15 },
    { text: "static-analysis     9     50.0%", color: t.static, size: 15 },
    { text: "tests               1      5.6%", color: t.tests, size: 15 },
    { text: "runtime             2     11.1%", color: t.runtime, size: 15 },
    { text: "judgment            4     22.2%", color: t.judgment, size: 15 },
    { text: "", color: t.text, size: 15 },
    { text: "Enforced by a check    13    72.2%", color: t.tests, size: 15 },
    { text: "Still a prompt          4    22.2%", color: t.judgment, size: 15 },
    { text: "Not mechanized          1     5.6%", color: t.gap, size: 15 },
    { text: "", color: t.text, size: 15 },
    { text: "13/13 failing examples were rejected.", color: t.fail, size: 15 },
    { text: "Clean sample: passed.", color: t.tests, size: 15 },
  ];
  const body = lines
    .map((line, i) => {
      const y = 78 + i * 24;
      if (!line.text) return "";
      const caret = i === 0
        ? `<rect x="700" y="${y - 14}" width="9" height="16" fill="${t.tests}">
            <animate attributeName="opacity" values="1;0.15;1" dur="1.1s" repeatCount="indefinite"/>
          </rect>`
        : "";
      return `<g>
        <text x="28" y="${y}" fill="${line.color}" font-family="${mono}" font-size="${line.size}">${esc(line.text)}</text>
        ${caret}
      </g>`;
    })
    .join("");
  return svg(
    960,
    540,
    `${stripe(960, t)}
    <rect x="0" y="6" width="960" height="534" fill="${t.bg}"/>
    <rect x="16" y="22" width="928" height="500" rx="14" fill="${t.panel}" stroke="${t.line}"/>
    <circle cx="40" cy="46" r="6" fill="#FF5F57"/>
    <circle cx="60" cy="46" r="6" fill="#FEBC2E"/>
    <circle cx="80" cy="46" r="6" fill="#28C840"/>
    <text x="480" y="51" text-anchor="middle" fill="${t.muted}" font-family="${sans}" font-size="13">rtc run · fixtures/sample-repo · offline</text>
    ${body}`,
  );
}

function features(t) {
  const items = [
    ["Scan", t.shape, "Instruction files become", "individual rules."],
    ["Classify", t.static, "The strongest layer that", "could enforce the rule."],
    ["Generate", t.tests, "ESLint, boundaries,", "path checks, asserts."],
    ["Prove", t.runtime, "A failing example shows", "the check actually fires."],
    ["Eval", t.judgment, "The same task, with", "the rule and without it."],
    ["Report", t.gap, "Code versus prompt,", "and which lines to delete."],
  ];
  const cards = items
    .map(([title, color, line1, line2], i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = 24 + col * 312;
      const y = 28 + row * 150;
      const dash = title === "Eval" ? `stroke-dasharray="6 4"` : "";
      return `<g>
        <rect x="${x}" y="${y}" width="296" height="134" rx="16" fill="${t.panel}" stroke="${color}" stroke-width="1.75" ${dash}/>
        <circle cx="${x + 28}" cy="${y + 36}" r="8" fill="${color}"/>
        <text x="${x + 48}" y="${y + 42}" fill="${t.text}" font-family="${sans}" font-size="20" font-weight="700">${esc(title)}</text>
        <text x="${x + 20}" y="${y + 78}" fill="${t.muted}" font-family="${sans}" font-size="15">${esc(line1)}</text>
        <text x="${x + 20}" y="${y + 100}" fill="${t.muted}" font-family="${sans}" font-size="15">${esc(line2)}</text>
      </g>`;
    })
    .join("");
  return svg(960, 340, `${stripe(960, t)}<rect x="0" y="6" width="960" height="334" fill="${t.bg}"/>${cards}`);
}

const files = {
  hero: hero,
  "before-after": beforeAfter,
  ladder,
  pipeline,
  "report-card": reportCard,
  demo: terminal,
  features,
};

for (const [name, theme] of Object.entries(themes)) {
  for (const [file, draw] of Object.entries(files)) {
    fs.writeFileSync(path.join(outDir, `${file}-${name}.svg`), draw(theme));
  }
}

console.log("wrote", Object.keys(files).length * 2, "svgs");
