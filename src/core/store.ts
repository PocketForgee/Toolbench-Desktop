// Zustand cache over the SQLite store: screens read from here, writes go through to Rust.
import { useEffect } from "react";
import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { db, type Pipeline, type Recent } from "./db";
import { setGrouping, type Grouping } from "./format";
import { inTauri } from "./ipc";
import { crossfade } from "../ui/motion";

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
    // The files opened lately go with the tools (Windows).
    if (__PC__ && inTauri()) await invoke("plugin:toolkit|clear_recent_files");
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
    crossfade(() => applyTheme(theme));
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
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "dark" ? "#1B1A1D" : "#F6F4EC");
  shell()?.lightBars(t !== "dark");
}

/**
 * The Android shell (MainActivity.kt): system bar heights and icon colours. Absent in the browser and on Windows.
 * Banner ads (context/DECISIONS.md): the shell lays the banner out below the WebView, so the page shrinks and nothing
 * on it can cover the ad; insets() then ends with the banner's height (0 when none loaded) and reports bottom 0,
 * as the banner sits over the gesture bar. adVisible(false) hides it for full-screen modes (useNoAd).
 */
const shell = () =>
  (
    globalThis as {
      ToolkitShell?: {
        insets(): string;
        lightBars(light: boolean): void;
        adVisible?(on: boolean): void;
        privacyRequired?(): boolean;
        privacyOptions?(): void;
      };
    }
  ).ToolkitShell;

/** Browser preview of the banner: open the app with ?ads (before the #) to see a 50px slot in place. */
const adPreview = typeof location !== "undefined" && new URLSearchParams(location.search).has("ads");

/** The status and navigation bars' heights as --sat/--sab, so bars and sheets clear them; html.ads while a banner shows. */
function applyInsets() {
  const [top, bottom, ad = 0] = (shell()?.insets() ?? (adPreview ? "0,50,50" : "")).split(",").map(Number);
  if (top === undefined || bottom === undefined || Number.isNaN(top) || Number.isNaN(bottom)) return;
  document.documentElement.style.setProperty("--sat", `${top}px`);
  document.documentElement.style.setProperty("--sab", `${bottom}px`);
  document.documentElement.classList.toggle("ads", ad > 0);
  document.documentElement.classList.toggle("adpreview", adPreview);
}

/** Ad consent (EEA, UK, Switzerland): Settings offers "Privacy choices" when the rules ask for it. */
export const adPrivacy = {
  required: () => shell()?.privacyRequired?.() ?? false,
  show: () => shell()?.privacyOptions?.(),
};

/** Hides the banner while a full-screen mode is up (presenting, screen and touch tests); counted, so overlaps nest. */
let noAd = 0;
export function useNoAd(on: boolean) {
  useEffect(() => {
    if (!on) return;
    if (noAd++ === 0) shell()?.adVisible?.(false);
    return () => {
      if (--noAd === 0) shell()?.adVisible?.(true);
    };
  }, [on]);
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
