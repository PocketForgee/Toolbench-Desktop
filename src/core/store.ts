// Zustand cache over the SQLite store: screens read from here, writes go through to Rust.
import { create } from "zustand";
import { db, type Pipeline, type Recent } from "./db";
import { setGrouping, type Grouping } from "./format";

export type ThemePref = "light" | "dark" | "system";

interface AppState {
  ready: boolean;
  recents: Recent[];
  pins: string[];
  pipelines: Pipeline[];
  theme: ThemePref;
  grouping: Grouping;
  setGrouping(g: Grouping): Promise<void>;
  load(): Promise<void>;
  touch(id: string): Promise<void>;
  clearRecents(): Promise<void>;
  togglePin(id: string): Promise<boolean>;
  resetPins(): Promise<void>;
  setTheme(t: ThemePref): Promise<void>;
  refreshPipelines(): Promise<void>;
}

export const useApp = create<AppState>((set, get) => ({
  ready: false,
  recents: [],
  pins: [],
  pipelines: [],
  theme: "light",
  grouping: "auto",
  async setGrouping(grouping) {
    setGrouping(grouping);
    set({ grouping });
    await db.setSetting("grouping", grouping);
  },
  async load() {
    const [recents, pins, theme, pipelines, grouping] = await Promise.all([
      db.recents(),
      db.pins(),
      db.setting("theme"),
      db.pipelines(),
      db.setting("grouping"),
    ]);
    const g = (grouping as Grouping) ?? "auto";
    setGrouping(g);
    set({ ready: true, recents, pins, pipelines, theme: (theme as ThemePref) ?? "light", grouping: g });
    applyTheme(get().theme);
  },
  async touch(id) {
    await db.touchRecent(id);
    set({ recents: await db.recents() });
  },
  async clearRecents() {
    await db.clearRecents();
    set({ recents: [] });
  },
  async togglePin(id) {
    const on = await db.togglePin(id);
    set({ pins: await db.pins() });
    return on;
  },
  async resetPins() {
    await db.resetPins();
    set({ pins: await db.pins() });
  },
  async setTheme(theme) {
    applyTheme(theme);
    set({ theme });
    await db.setSetting("theme", theme);
  },
  async refreshPipelines() {
    set({ pipelines: await db.pipelines() });
  },
}));

const dark = () => matchMedia("(prefers-color-scheme: dark)").matches;

/** DESIGN.md §13: light by default; System follows the OS. */
export function applyTheme(pref: ThemePref) {
  const t = pref === "system" ? (dark() ? "dark" : "light") : pref;
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "dark" ? "#161A2E" : "#F7F2E8");
  shell()?.lightBars(t !== "dark");
}

/** The Android shell (MainActivity.kt): system bar heights and icon colours. Absent in the browser and on Windows. */
const shell = () =>
  (globalThis as { ToolkitShell?: { insets(): string; lightBars(light: boolean): void } }).ToolkitShell;

/** The status and navigation bars' heights as --sat/--sab, so bars and sheets clear them. */
function applyInsets() {
  const [top, bottom] = (shell()?.insets() ?? "").split(",").map(Number);
  if (top === undefined || bottom === undefined || Number.isNaN(top) || Number.isNaN(bottom)) return;
  document.documentElement.style.setProperty("--sat", `${top}px`);
  document.documentElement.style.setProperty("--sab", `${bottom}px`);
}
if (typeof window !== "undefined") {
  applyInsets();
  addEventListener("toolkit-insets", applyInsets);
  addEventListener("resize", applyInsets);
}
if (typeof matchMedia !== "undefined")
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (useApp.getState().theme === "system") applyTheme("system");
  });
