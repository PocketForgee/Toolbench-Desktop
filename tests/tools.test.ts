// Runs every built tool's examples (Definition of Done §2) and a 200-input fuzz pass (§4).
import { afterEach, describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { byId } from "../src/core/catalog";
import { ToolError, type RunContext, type ToolDef } from "../src/core/types";

const mods = import.meta.glob<{ default: ToolDef<unknown, unknown, Record<string, unknown>> }>(
  ["../src/tools/*/*.ts", "!../src/tools/_lib/**"],
  { eager: true },
);
const defs = Object.entries(mods).map(([path, m]) => [path.split("/").pop()!.replace(".ts", ""), m.default] as const);
const ctx: RunContext = {
  signal: new AbortController().signal,
  progress: () => {},
  engine: () => Promise.reject(new Error("no engine in unit tests")),
};
const heavy = new Set(["file", "studio"]);

/** Online tools get canned answers (by URL part); anything else fails like being offline. */
function stubFetch(answers: Record<string, unknown> = {}) {
  vi.stubGlobal("fetch", async (url: string | URL | Request) => {
    const u = String(url instanceof Request ? url.url : url);
    const hit = Object.entries(answers).find(([k]) => u.includes(k));
    if (!hit) throw new TypeError("Failed to fetch");
    return new Response(typeof hit[1] === "string" ? hit[1] : JSON.stringify(hit[1]), { status: 200 });
  });
}
afterEach(() => vi.unstubAllGlobals());

describe.each(defs)("%s", (file, def) => {
  it("matches its file name and the catalog", () => {
    expect(def.id).toBe(file);
    const c = byId.get(def.id);
    expect(c, "id is in the catalog").toBeTruthy();
    expect(def.name).toBe(c!.name);
    expect(def.category).toBe(c!.category);
    expect(def.platforms.sort()).toEqual([...c!.platforms].sort());
    expect(!!def.online).toBe(c!.online);
    expect(def.about.length).toBeGreaterThan(10);
    expect(def.keywords.length).toBeGreaterThan(2);
    expect(def.examples.length).toBeGreaterThanOrEqual(3);
  });

  if (heavy.has(def.template)) return; // file tools are tested against the Rust engine (cargo test)

  it.each(def.examples.map((e) => [e.name, e] as const))("example: %s", async (_, ex) => {
    const opts = { ...(def.options?.defaults ?? {}), ...(ex.opts ?? {}) };
    stubFetch(ex.fetch);
    const run = def.run(ex.input, opts, ctx);
    if (ex.error) {
      await expect(run).rejects.toBeInstanceOf(ToolError);
      await expect(run).rejects.toThrow(new RegExp(ex.error, "i"));
      return;
    }
    const out = await run;
    if (def.preview) expect(Array.isArray(def.preview(out, opts, ex.input))).toBe(true);
    if (typeof ex.expect === "function")
      expect((ex.expect as (o: unknown) => boolean)(out), JSON.stringify(out).slice(0, 800)).toBe(true);
    else if (typeof ex.expect === "number") expect(out as number).toBeCloseTo(ex.expect, 9);
    else expect(out).toEqual(ex.expect);
  });

  it("never fails with anything but a ToolError on random input (200 runs)", async () => {
    const sample = def.examples[0]!;
    // Random values shaped like the first example's input and options.
    const like = (v: unknown): fc.Arbitrary<unknown> =>
      typeof v === "string"
        ? fc.string({ unit: "grapheme", maxLength: 300 })
        : typeof v === "number"
          ? fc.oneof(fc.double(), fc.integer(), fc.constant(NaN))
          : typeof v === "boolean"
            ? fc.boolean()
            : v && typeof v === "object" && !Array.isArray(v)
              ? fc.record(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, like(x)])))
              : fc.constant(v);
    stubFetch();
    await fc.assert(
      fc.asyncProperty(like(sample.input), like({ ...(def.options?.defaults ?? {}) }), async (input, opts) => {
        try {
          await def.run(input, opts as Record<string, unknown>, ctx);
        } catch (e) {
          if (!(e instanceof ToolError)) throw e;
        }
      }),
      { numRuns: 200 },
    );
  }, 60_000); // key generators make 200 real RSA keys
});
