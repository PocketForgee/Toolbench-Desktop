// Typed calls to the Rust SQLite store (src-tauri/src/store.rs).
// Outside Tauri (vite dev in a browser, tests) an in-memory copy stands in, so screens still work.
import { invoke } from "@tauri-apps/api/core";
import { inTauri } from "./ipc";
import { PINNED } from "./search";

export interface Recent {
  id: string;
  at: number;
}
export interface Series {
  id: number;
  name: string;
}
export interface Entry {
  series: number;
  day: string;
  value: number;
}
export interface Pipeline {
  id: number;
  steps: string[];
  uses: number;
  saved: boolean;
}

export interface Db {
  recents(): Promise<Recent[]>;
  touchRecent(id: string): Promise<void>;
  clearRecents(): Promise<void>;
  pins(): Promise<string[]>;
  togglePin(id: string): Promise<boolean>;
  resetPins(): Promise<void>;
  setting(key: string): Promise<string | null>;
  setSetting(key: string, value: string): Promise<void>;
  trackerSeries(tool: string): Promise<Series[]>;
  addSeries(tool: string, name: string): Promise<number>;
  removeSeries(id: number): Promise<void>;
  setEntry(series: number, day: string, value: number | null): Promise<void>;
  trackerEntries(tool: string, fromDay: string): Promise<Entry[]>;
  recordChain(steps: string[]): Promise<Pipeline>;
  savePipeline(id: number, saved: boolean): Promise<void>;
  pipelines(): Promise<Pipeline[]>;
}

const tauriDb: Db = {
  recents: () => invoke("recents"),
  touchRecent: (id) => invoke("touch_recent", { id }),
  clearRecents: () => invoke("clear_recents"),
  pins: () => invoke("pins"),
  togglePin: (id) => invoke("toggle_pin", { id }),
  resetPins: () => invoke("reset_pins"),
  setting: (key) => invoke("setting", { key }),
  setSetting: (key, value) => invoke("set_setting", { key, value }),
  trackerSeries: (tool) => invoke("tracker_series", { tool }),
  addSeries: (tool, name) => invoke("add_series", { tool, name }),
  removeSeries: (id) => invoke("remove_series", { id }),
  setEntry: (series, day, value) => invoke("set_entry", { series, day, value }),
  trackerEntries: (tool, fromDay) => invoke("tracker_entries", { tool, fromDay }),
  recordChain: (steps) => invoke("record_chain", { steps }),
  savePipeline: (id, saved) => invoke("save_pipeline", { id, saved }),
  pipelines: () => invoke("pipelines"),
};

/** Same behaviour as crates/engine/src/db.rs, kept in memory. */
export function memoryDb(): Db {
  let recents: Recent[] = [];
  let pins = [...PINNED];
  const settings = new Map<string, string>();
  const series: (Series & { tool: string })[] = [];
  let entries: Entry[] = [];
  const chains: Pipeline[] = [];
  let nextId = 1;
  const ok = <T>(v: T) => Promise.resolve(v);
  return {
    recents: () => ok([...recents]),
    touchRecent: (id) => {
      recents = [{ id, at: Date.now() }, ...recents.filter((r) => r.id !== id)].slice(0, 50);
      return ok(undefined);
    },
    clearRecents: () => ok(void (recents = [])),
    pins: () => ok([...pins]),
    togglePin: (id) => {
      const on = !pins.includes(id);
      pins = on ? [...pins, id] : pins.filter((p) => p !== id);
      return ok(on);
    },
    resetPins: () => ok(void (pins = [...PINNED])),
    setting: (key) => ok(settings.get(key) ?? null),
    setSetting: (key, value) => ok(void settings.set(key, value)),
    trackerSeries: (tool) => ok(series.filter((s) => s.tool === tool).map(({ id, name }) => ({ id, name }))),
    addSeries: (tool, name) => {
      const id = nextId++;
      series.push({ id, name, tool });
      return ok(id);
    },
    removeSeries: (id) => {
      series.splice(
        series.findIndex((s) => s.id === id),
        1,
      );
      entries = entries.filter((e) => e.series !== id);
      return ok(undefined);
    },
    setEntry: (s, day, value) => {
      entries = entries.filter((e) => !(e.series === s && e.day === day));
      if (value != null) entries.push({ series: s, day, value });
      return ok(undefined);
    },
    trackerEntries: (tool, fromDay) => {
      const ids = new Set(series.filter((s) => s.tool === tool).map((s) => s.id));
      return ok(entries.filter((e) => ids.has(e.series) && e.day >= fromDay).sort((a, b) => (a.day < b.day ? -1 : 1)));
    },
    recordChain: (steps) => {
      let p = chains.find((c) => c.steps.join() === steps.join());
      if (!p) chains.push((p = { id: nextId++, steps, uses: 0, saved: false }));
      p.uses++;
      return ok({ ...p });
    },
    savePipeline: (id, saved) => ok(void chains.filter((c) => c.id === id).forEach((c) => (c.saved = saved))),
    pipelines: () => ok(chains.filter((c) => c.saved).map((c) => ({ ...c }))),
  };
}

export const db: Db = inTauri() ? tauriDb : memoryDb();
