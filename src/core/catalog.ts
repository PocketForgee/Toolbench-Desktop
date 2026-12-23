import data from "./catalog.json";
import type { CatalogTool, Category, Platform } from "./types";

export const catalog = data as unknown as { total: number; counts: Record<Category, number>; tools: CatalogTool[] };

// Built tools' keywords (generated from their ToolDefs by tests/keywords.test.ts), so search finds them by
// the words people type without loading every tool. Loaded on the first search, not at startup: the index
// grows with every built tool and Home never needs it.
let kw: Promise<void> | null = null;
export const loadKeywords = () =>
  (kw ??= import("./keywords.json").then((m) => {
    for (const t of catalog.tools) t.keywords = (m.default as Record<string, string[]>)[t.id];
  }));

// One line under each tool's name in a group's list (the first sentence of its about), loaded with the group.
let blurbs: Promise<Record<string, string>> | null = null;
export const loadBlurbs = () => (blurbs ??= import("./blurbs.json").then((m) => m.default as Record<string, string>));

export const byId = new Map(catalog.tools.map((t) => [t.id, t]));

/** DESIGN.md §2.2: group order, and the pastel each group keeps everywhere. */
export const ORDER: Category[] = [
  "Images",
  "PDF",
  "Data",
  "Developer",
  "Text & writing",
  "Media",
  "Files",
  "Design",
  "Utilities",
  "Finance",
  "Business",
  "Security",
  "Social",
  "Health",
  "Student",
  "Math",
  "Productivity",
  "Home & DIY",
  "Kitchen",
  "Travel",
  "Device",
];

export const DESC: Record<Category, string> = {
  Images: "Compress, resize, convert and crop photos",
  PDF: "Merge, split, compress, sign and convert",
  Data: "CSV, Excel and JSON",
  Developer: "Formatters, encoders and generators",
  "Text & writing": "Count, clean, convert and check text",
  Media: "Trim, convert and compress audio and video",
  Files: "ZIP, RAR, 7z and TAR archives",
  Design: "Colours, fonts, SVG and print",
  Utilities: "Units, QR codes and calculators",
  Finance: "Loans, savings, tax and budgets",
  Business: "Invoices, receipts and margins",
  Security: "Passwords, hashes and metadata",
  Social: "Post sizes, captions and links",
  Health: "BMI, calories, sleep and logs",
  Student: "Grades, citations and science",
  Math: "Equations, statistics and graphs",
  Productivity: "Notes, lists, planners and timers",
  "Home & DIY": "Paint, tiles, concrete and wiring",
  Kitchen: "Recipe scaling and conversions",
  Travel: "Trip costs, fuel and distance",
  Device: "Screen, touch and sensor tests",
};

/** The pastel each group keeps everywhere: its badge in Browse and the tint behind its tools' icons. */
const HUE: Record<Category, string> = {
  Images: "blue",
  PDF: "peach",
  Data: "sage",
  Developer: "lavender",
  "Text & writing": "amber",
  Media: "rose",
  Files: "slate",
  Design: "apricot",
  Utilities: "mint",
  Finance: "periwinkle",
  Business: "amber",
  Security: "slate",
  Social: "blue",
  Health: "rose",
  Student: "periwinkle",
  Math: "lavender",
  Productivity: "mint",
  "Home & DIY": "apricot",
  Kitchen: "peach",
  Travel: "sage",
  Device: "slate",
};
export const hue = (g: Category) => `var(--p-${HUE[g] ?? "blue"})`;

export const groups: Record<Category, CatalogTool[]> = Object.fromEntries(ORDER.map((g) => [g, []])) as never;
for (const t of catalog.tools) groups[t.category].push(t);

/** Tools that run on Android (1,001 of 1,010). */
export const androidTools = catalog.tools.filter((t) => t.platforms.includes("android"));

/** Where this copy runs: the Windows app lists the Windows tools; Android and the browser preview, the phone's. */
export const PLATFORM: Platform =
  typeof navigator !== "undefined" &&
  !/Android/i.test(navigator.userAgent) &&
  ("__TAURI_INTERNALS__" in globalThis ||
    // Browser preview of the Windows app: open it with ?desktop (before the #).
    (typeof location !== "undefined" && new URLSearchParams(location.search).has("desktop")))
    ? "windows"
    : "android";
export const hereTools =
  PLATFORM === "android" ? androidTools : catalog.tools.filter((t) => t.platforms.includes(PLATFORM));

/** Small status line for a tool row: online, platform-only or regional. */
export const metaOf = (t: CatalogTool) =>
  t.online
    ? "Needs internet"
    : t.platforms.length === 1
      ? t.platforms[0] === "android"
        ? "Android only"
        : "Windows only"
      : t.region === "IN"
        ? "India"
        : (t.region ?? "");
