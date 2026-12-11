// Assigns every tool in prototypes/shared/catalog.json to exactly one build phase (Android first).
// Writes build-plan/tools/phase-NN.json and build-plan/tools/desktop-later.json.
// The checklist (context/TOOLS.md) is rendered by tools/progress.mjs, which keeps the ticks.
// Run: node tools/plan-phases.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const root = new URL("..", import.meta.url);
const { tools } = JSON.parse(readFileSync(new URL("prototypes/shared/catalog.json", root), "utf8"));

const PILOTS = ["word-counter", "password-generator", "emi-calculator", "unit-converter", "habit-tracker", "image-compressor", "zip-creator"];
const STUDIO = /\b(Studio|Editor|Maker|Builder|Board|Whiteboard|Mind Map|Flowchart|Gantt|Recorder|Playground|Graphing Calculator|Tuner|Sketchpad|Teleprompter|Planner)\b/;
const NOT_STUDIO = /(Query String|UTM Link|Conventional Commit) Builder|Quantity Planner|Room Area Planner/;
const PHASES = {
  2: "Shell, platform and pilot tools",
  3: "Text, developer, security, social text and design code tools",
  4: "Calculators, converters and everyday numbers",
  5: "Images (Rust image engine)",
  6: "PDF and documents",
  7: "Data and files",
  8: "Media (FFmpeg)",
  9: "Studios, trackers and device tools",
};

function phaseOf(t) {
  if (!t.platforms.includes("android")) return "desktop";
  if (PILOTS.includes(t.id)) return 2;
  if (t.category === "Images") return 5;
  if (t.category === "PDF") return 6;
  if (t.category === "Media") return 8;
  if (t.category === "Data" || t.category === "Files") return 7;
  if (t.template === "tracker" || t.category === "Device" || !t.platforms.includes("windows")) return 9;
  if (t.category === "Social" && t.template === "generator") return 5; // post-size images
  if (t.category === "Business" && t.template === "generator") return 6; // invoices, receipts, letters → PDF
  if (STUDIO.test(t.name) && !NOT_STUDIO.test(t.name) && t.template !== "calculator" && t.template !== "converter") return 9;
  if (["Developer", "Text & writing", "Security", "Social", "Design"].includes(t.category)) return 3;
  return 4;
}

const out = {};
for (const t of tools) (out[phaseOf(t)] ??= []).push(t);

// self-check: every tool placed once, pilots all found
const placed = Object.values(out).flat();
console.assert(placed.length === tools.length && new Set(placed.map((t) => t.id)).size === tools.length, "every tool exactly once");
console.assert(PILOTS.every((id) => out[2].some((t) => t.id === id)), "all pilots exist");

const dir = new URL("build-plan/tools/", root);
mkdirSync(dir, { recursive: true });
const slim = (t) => ({ id: t.id, name: t.name, category: t.category, template: t.template, online: t.online, region: t.region, platforms: t.platforms });
for (const [k, list] of Object.entries(out)) {
  const file = k === "desktop" ? "desktop-later.json" : `phase-${String(k).padStart(2, "0")}.json`;
  writeFileSync(new URL(file, dir), JSON.stringify(list.map(slim), null, 1) + "\n");
}
for (const [k, list] of Object.entries(out)) console.log(k, list.length);
console.log("Now run: node tools/progress.mjs");
