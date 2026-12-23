/// <reference types="node" />
// The right-click menu in File Explorer: keeps crates/explorer-menu/menu.tsv in step with the ToolDefs, and checks
// that every tool that reads a file has a place and a flow.
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  anyFileTools,
  asked,
  besideName,
  buildMenu,
  extsFor,
  flowOf,
  leastFiles,
  menuFile,
  textExt,
  textName,
  toolsFor,
  wantsFolder,
} from "../src/core/explorer";
import type { ToolDef } from "../src/core/types";
import { FOLDER_TOOLS } from "../src/shell/desktopSheets";

const mods = import.meta.glob<{ default: ToolDef<never, never, never> }>(
  ["../src/tools/*/*.ts", "!../src/tools/_lib/**"],
  { eager: true },
);
const defs = Object.values(mods).map((m) => m.default);
const here = defs.filter((d) => d.platforms.includes("windows"));
const byId = new Map(defs.map((d) => [d.id, d]));
const menu = buildMenu(defs);
const FILE = new URL("../crates/explorer-menu/menu.tsv", import.meta.url);
const of = (ext: string) => menu.types.find((t) => t.exts.includes(ext));
const ids = (ext: string) => of(ext)!.groups.flatMap(([, x]) => x);

describe("explorer menu", () => {
  it("menu.tsv matches the ToolDefs (rewritten locally, checked in CI)", () => {
    const text = menuFile(menu);
    let have = "";
    try {
      have = readFileSync(FILE, "utf8").replaceAll("\r\n", "\n");
    } catch {
      /* first run */
    }
    if (have !== text) {
      if (process.env.CI) expect.fail("crates/explorer-menu/menu.tsv is stale: run pnpm test locally and commit it");
      writeFileSync(FILE, text);
    }
  });

  it("offers every file tool, and says which others are left out", () => {
    for (const d of here.filter((d) => d.template === "file" || d.template === "inspect"))
      expect(menu.tools.has(d.id), d.id).toBe(true);
    // A new studio or text tool lands in this list until src/core/explorer.ts names the files it suits.
    const left = here.filter((d) => ["studio", "text"].includes(d.template) && !extsFor(d)).map((d) => d.id);
    expect(left.sort()).toMatchSnapshot();
  });

  it("names only tools and options that exist", () => {
    for (const id of menu.tools.keys()) {
      const d = byId.get(id)!;
      const keys = d.options?.fields.map((f) => f.key) ?? [];
      if (flowOf(d) === "ask") expect(keys.length, id).toBeGreaterThan(0);
      for (const k of asked(id) ?? []) expect(keys, id).toContain(k);
    }
  });

  it("asks for a password, or any text a tool can't do without, before running", () => {
    for (const id of menu.tools.keys()) {
      const d = byId.get(id)!;
      const secret = d.options?.fields.some((f) => f.type === "text" && f.secret);
      // Extractors run first and ask only when the archive turns out to be locked.
      if (secret && !/extractor$|archive-browser/.test(id)) expect(flowOf(d), id).not.toBe("run");
    }
  });

  it("puts the usual tools first", () => {
    expect(of("pdf")!.top).toEqual(expect.arrayContaining(["merge-pdf", "compress-pdf", "split-pdf"]));
    expect(of("jpg")!.top).toEqual(expect.arrayContaining(["image-compressor", "images-to-pdf"]));
    expect(of("mp4")!.top[0]).toBe("compress-video");
    expect(of("zip")!.top[0]).toBe("zip-extractor");
    for (const t of menu.types) expect(t.top.length, t.exts.join()).toBeGreaterThan(0);
  });

  it("offers only what fits the type", () => {
    expect(ids("pdf")).not.toContain("image-compressor");
    expect(ids("png")).not.toContain("jpg-to-png");
    expect(ids("json")).toContain("json-formatter");
    expect(of("exe")).toBeUndefined();
    // A photo can be a song's cover, but isn't offered the tag editor by itself.
    expect(ids("jpg")).toContain("+id3-tag-and-album-art-editor");
    expect(ids("mp3")).toContain("id3-tag-and-album-art-editor");
    for (const t of menu.types) {
      expect(new Set(ids(t.exts[0]!)).size).toBe(ids(t.exts[0]!).length);
      for (const [g, x] of t.groups) expect(x.length, `${t.exts[0]} ${g}`).toBeLessThanOrEqual(30);
    }
  });

  it("names results so the original is never confused with them", () => {
    expect(textName("json-formatter", "a.b.json", "{}")).toBe("a.b-formatted.json");
    expect(textName("csv-to-json", "a.csv", "[]")).toBe("a.json");
    expect(textName("word-counter", "a.txt", "x")).toBeNull();
    expect(textExt("yaml-json", "yaml", '{"a":1}')).toBe("json");
    expect(textExt("yaml-json", "json", "a: 1")).toBe("yaml");
    expect(besideName("A.jpg", ["a.jpg"], "Image Resizer")).toBe("A (Image Resizer).jpg");
    expect(besideName("a-small.jpg", ["a.jpg"], "Image Resizer")).toBe("a-small.jpg");
    expect(wantsFolder("zip-extractor", ["a", "b"], 1)).toBe(true);
    expect(wantsFolder("image-compressor", ["a", "b", "c", "d"], 4)).toBe(false);
    expect(wantsFolder("pdf-to-jpg", ["1", "2", "3", "4"], 1)).toBe(true);
  });

  it("lists the same tools in the small window", () => {
    const find = (exts: string[], n: number) =>
      toolsFor(menuFile(menu), exts, n).flatMap(([, t]) => t.map((x) => x.id));
    expect(new Set(find(["pdf"], 1))).toEqual(new Set(ids("pdf")));
    expect(find(["pdf"], 2)).not.toContain("pdf-viewer");
    expect(find(["jpg", "pdf"], 2)).toContain("zip-creator");
    expect(find(["jpg", "mp3"], 2)).toContain("id3-tag-and-album-art-editor");
    expect(find(["jpg"], 1)).not.toContain("id3-tag-and-album-art-editor");
    expect(find(["exe"], 1)).toEqual([]);
  });

  it("offers the tools that take any file for a type with none of its own", () => {
    const any = anyFileTools(menuFile(menu), 1).flatMap(([, t]) => t.map((x) => x.id));
    expect(any).toEqual(expect.arrayContaining(["zip-creator", "encrypt-file", "file-hash-checksum"]));
    for (const id of any) expect(extsFor(byId.get(id)!), id).toBe("any");
  });

  it("gives a folder the same tools in Explorer as in the app", () => {
    const hooks = readFileSync(new URL("../src-tauri/windows/hooks.nsh", import.meta.url), "utf8");
    const there = [...hooks.matchAll(/TB_FOLDER_TOOL "\d" "([a-z0-9-]+)"/g)].map((m) => m[1]);
    expect(there).toEqual(FOLDER_TOOLS);
    for (const id of FOLDER_TOOLS) expect(byId.has(id), id).toBe(true);
  });

  it("offers a program's source the text tools, and a picture of it", () => {
    expect(ids("py")).toEqual(expect.arrayContaining(["code-to-image", "line-counter", "find-and-replace"]));
    expect(ids("txt")).toEqual(expect.arrayContaining(["case-converter", "base64-encoder", "url-decoder"]));
    expect(textName("base64-encoder", "a.txt", "x")).toBe("a-edited.txt");
  });

  it("knows which tools need a second file", () => {
    expect(leastFiles("merge-pdf")).toBe(2);
    expect(leastFiles("compress-pdf")).toBe(1);
    for (const id of menu.tools.keys()) if (leastFiles(id) > 1) expect(byId.get(id)!.file?.many, id).toBe(true);
  });
});
