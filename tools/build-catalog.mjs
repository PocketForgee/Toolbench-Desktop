// Builds src/core/catalog.json (1000 tools, copied to prototypes/shared/) from:
//   1. the parity list (551 tool names, snapshot in tools/parity.json, fetched once with --fetch)
//   2. docs/TOOLS-new.md (our 449 new tools)
// Usage: node tools/build-catalog.mjs [--fetch]
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const PARITY = "tools/parity.json";
const OUT = "src/core/catalog.json"; // source of truth; a copy goes to prototypes/shared for the HTML prototypes
const PROTO_COPY = "prototypes/shared/catalog.json";

// Featured tools on the reference index have no section heading; map them by hand.
const FEATURED = {
  "Photo Editor": "Image tools", "Screenshot Studio": "Image tools", "Image Compressor": "Image tools",
  "PDF Editor": "PDF tools", "PDF Studio": "PDF tools", "Merge PDF": "PDF tools",
  "CSV Studio": "Data tools", "JSON Formatter": "Data tools", "Mock Data Generator": "Data tools",
  "Color Picker": "Design tools", "Regex Tester": "Developer tools", "Diff Checker": "Developer tools",
  "Markdown Editor": "Text tools", "Text Cleaner": "Text tools", "Word Counter": "Text tools",
  "Gradient Generator": "Design tools", "Contrast Checker": "Design tools",
  "File Inspector": "File tools", "ZIP Extractor": "File tools",
  "QR Code Generator": "Utilities", "Unit Converter": "Utilities", "Compound Interest": "Utilities",
  "Invoice Generator": "Business tools", "Receipt Generator": "Business tools",
  "Social Image Maker": "Social media tools", "URL Cleaner": "Privacy & security",
  "Password Generator": "Privacy & security", "Unlock PDF": "PDF tools",
  "Audio Trimmer": "Media tools", "Trim Video": "Media tools",
};

if (process.argv.includes("--fetch") || !existsSync(PARITY)) {
  const html = await (await fetch("https://jellykit.site/tools/")).text();
  const main = html.slice(html.indexOf("<main"));
  const clean = (x) => x.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  const seen = new Set(); const rows = []; let section = "";
  for (const m of main.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>|<a[^>]*href="\/tools\/([a-z0-9-]+)\/"[^>]*>([\s\S]*?)<\/a>/g)) {
    if (m[1]) { section = clean(m[1]).replace(/\s*\(\d+\)$/, ""); continue; }
    if (seen.has(m[2])) continue; seen.add(m[2]);
    const name = clean(m[3]);
    rows.push({ slug: m[2], name, section: section.startsWith("Categories") ? (FEATURED[name] ?? "?") : section });
  }
  writeFileSync(PARITY, JSON.stringify(rows, null, 1));
  console.log("parity snapshot:", rows.length);
}

const parity = JSON.parse(readFileSync(PARITY, "utf8"));

// Our categories (21). Parity sections map onto them; some tools move by name.
const SECTION_TO_CAT = {
  "Image tools": "Images", "PDF tools": "PDF", "Data tools": "Data", "Developer tools": "Developer",
  "Text tools": "Text & writing", "Design tools": "Design", "File tools": "Files", "Utilities": "Utilities",
  "Business tools": "Business", "Social media tools": "Social", "Privacy & security": "Security", "Media tools": "Media",
};
const NEW_TO_CAT = {
  "Student & Education": "Student", "Math": "Math", "Personal Finance": "Finance", "Productivity": "Productivity",
  "Health & Fitness": "Health", "Home & DIY": "Home & DIY", "Kitchen & Food": "Kitchen", "Travel & Auto": "Travel",
  "Writing & Language": "Text & writing", "Developer extras": "Developer", "Design extras": "Design",
  "Images extras": "Images", "PDF extras": "PDF", "Data extras": "Data", "Files extras": "Files",
  "Media extras": "Media", "Security extras": "Security", "Social & Creator extras": "Social",
  "Business extras": "Business", "Utilities extras": "Utilities", "Device tools": "Device",
};
const FINANCE_RE = /\b(Loan|EMI|Mortgage|SIP|CAGR|Interest|Inflation|Savings Goal|Rule of 72|ROI Calculator|Salary|Freelance Rate|Tip Calculator|Discount Calculator|Split Bill|VAT|Unit Price)\b/;
const HEALTH_RE = /\b(BMI|Calorie|Running Pace)\b/;
const REGION = [
  [/India|PPF|EPF|NPS|HRA|Gratuity|CTC|GST|Bigha|Lakh|Exam Form|Devanagari|Delivery Challan|Rent Receipt/, "IN"],
  [/\bUS\b|401\(k\)/, "US"], [/\bUK\b/, "UK"],
];

const templateOf = (name, cat) => {
  if (/Tracker|Log\b|Journal|Kanban|To-Do|Habit|Vault|Notes|Ledger|Cash Book|Planner$/.test(name)) return "tracker";
  if (/Convert|→|↔| to [A-Z]/.test(name) && !["Images", "PDF", "Media", "Files"].includes(cat)) return "converter";
  if (["Images", "PDF", "Media", "Files"].includes(cat)) return "file";
  if (/Calculator|Estimator|Solver|Planner|Counter$|Score|Checker|Converter/.test(name)) return "calculator";
  if (/Generator|Maker|Builder|Picker|Template/.test(name)) return "generator";
  return "text";
};

const slugify = (s) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const tools = [];
const add = (name, cat, source) => {
  const platforms = /\(desktop\)/.test(name) ? ["windows"] : /\(Android\)/.test(name) ? ["android"] : ["windows", "android"];
  // HTTP Client and WebSocket Client talk to servers the user names; approved as online tools.
  const online = /\(online/.test(name) || /^(HTTP Client|WebSocket Client)$/.test(name);
  const clean = name.replace(/\s*\((desktop|Android)\)/, "");
  let category = cat;
  if (FINANCE_RE.test(clean) && (cat === "Utilities" || cat === "Business")) category = "Finance";
  if (HEALTH_RE.test(clean) && cat === "Utilities") category = "Health";
  const region = REGION.find(([re]) => re.test(clean))?.[1] ?? null;
  tools.push({ id: slugify(clean), name: clean, category, template: templateOf(clean, category), region, platforms, online, source });
};

for (const t of parity) add(t.name.replace(/\b\w/g, (c) => c), SECTION_TO_CAT[t.section] ?? (() => { throw new Error("no category for " + t.name + " / " + t.section); })(), "parity");

const md = readFileSync("docs/TOOLS-new.md", "utf8");
const split = (s) => { const o = []; let d = 0, c = ""; for (const ch of s) { if (ch === "(") d++; if (ch === ")") d--; if (ch === "," && !d) { o.push(c.trim()); c = ""; } else c += ch; } if (c.trim()) o.push(c.trim()); return o; };
for (const m of md.matchAll(/### (.+?) \((\d+)\)\n(.+)/g)) {
  const items = split(m[3]);
  console.assert(items.length === +m[2], "count mismatch in " + m[1]);
  for (const n of items) add(n, NEW_TO_CAT[m[1]], "new");
}

// Integrity checks: 1000 tools, unique ids, every tool has a category.
const ids = new Set(tools.map((t) => t.id));
console.assert(tools.length === 1000, "expected 1000 tools, got " + tools.length);
console.assert(ids.size === tools.length, "duplicate ids: " + (tools.length - ids.size));
console.assert(tools.every((t) => t.category), "tool without category");

const counts = {};
for (const t of tools) counts[t.category] = (counts[t.category] ?? 0) + 1;
const json = JSON.stringify({ generated: new Date().toISOString().slice(0, 10), total: tools.length, counts, tools });
writeFileSync(OUT, json);
writeFileSync(PROTO_COPY, json);
console.log(tools.length, "tools,", ids.size, "unique ids");
console.log(counts);
