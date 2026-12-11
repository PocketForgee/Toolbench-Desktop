// PHASE-03 batch 3: generated code parses (TypeScript's parser for JS/TS output, snapshots for the
// other languages), and every two-way converter round-trips.
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import ts from "typescript";
import type { RunContext, ToolDef } from "../src/core/types";
import { emit, model, SAMPLE, type Lang } from "../src/tools/_lib/jsontypes";
import { compressV6, formatV4, parseV4, parseV6 } from "../src/tools/_lib/ip";
import { parseCurl, toCurl } from "../src/tools/_lib/http";
import { parseBase } from "../src/tools/developer/number-base-converter";

const mods = import.meta.glob<{ default: ToolDef<string, unknown, Record<string, unknown>> }>(
  "../src/tools/developer/*.ts",
  {
    eager: true,
  },
);
const tool = (id: string) => Object.values(mods).find((m) => m.default.id === id)!.default;
const ctx = { signal: new AbortController().signal, progress: () => {}, engine: () => Promise.reject() } as RunContext;
const run = async (id: string, s: string, o: Record<string, unknown> = {}) =>
  (await tool(id).run(s, { ...(tool(id).options?.defaults ?? {}), ...o }, ctx)) as string;

/** Syntax errors only (no type checking): the output must be valid TS/JS as written. */
function syntaxErrors(code: string, tsx = false) {
  const r = ts.transpileModule(code, {
    reportDiagnostics: true,
    fileName: tsx ? "x.tsx" : "x.ts",
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.Preserve },
  });
  return (r.diagnostics ?? []).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
}

const json = fc.jsonValue({ maxDepth: 3 }).map((v) => JSON.stringify(v));
const objects = fc
  .array(
    fc.dictionary(
      fc.constantFrom("id", "name", "user_name", "2fa", "type", "class", "x-y", "tags", "nested"),
      fc.jsonValue({ maxDepth: 2 }),
    ),
    {
      minLength: 1,
      maxLength: 4,
    },
  )
  .map((v) => JSON.stringify(v));

describe("JSON to code", () => {
  const langs: Lang[] = ["go", "pydantic", "rust", "kotlin", "java", "csharp", "swift", "zod"];
  it.each(langs)("%s matches its snapshot", (lang) => {
    expect(emit(model(SAMPLE, "Root"), lang)).toMatchSnapshot();
  });

  it("Zod output parses as TypeScript for any JSON (fast-check)", () => {
    fc.assert(
      fc.property(fc.oneof(objects, json), (src) => {
        let out: string;
        try {
          out = emit(model(src, "Root"), "zod");
        } catch {
          return; // not an object: a ToolError, covered by the fuzz test
        }
        expect(syntaxErrors(out)).toEqual([]);
      }),
      { numRuns: 200 },
    );
  });

  it("every language gives each field a distinct name", () => {
    const src = JSON.stringify({ user_name: 1, userName: 2, "user-name": 3 });
    for (const lang of ["go", "rust", "kotlin", "csharp", "swift"] as Lang[]) {
      const out = emit(model(src, "Root"), lang);
      expect(out, lang).toMatch(/[uU]ser_?[nN]ame2/);
      expect(out, lang).toMatch(/[uU]ser_?[nN]ame3/);
    }
  });
});

describe("generated request code parses", () => {
  const cmds = [
    `curl 'https://x.io/a?b=1' -H 'Accept: application/json' -H 'Content-Type: application/json' --data-raw '{"a":[1,{"b":null}]}'`,
    "curl -X PUT https://x.io -F name=Ana -F file=@pic.png -u u:p",
    "curl -I https://x.io",
    "curl https://x.io -d 'a=1&b=two words'",
  ];
  it.each(cmds)("fetch and axios: %s", async (c) => {
    expect(syntaxErrors(await run("curl-converter", c, { to: "fetch" }))).toEqual([]);
    expect(syntaxErrors(await run("curl-converter", c, { to: "axios" }))).toEqual([]);
  });

  it("curl → model → curl round-trips (fast-check)", () => {
    const word = fc.stringMatching(/^[A-Za-z0-9 '"$!{}=&?-]{0,20}$/);
    fc.assert(
      fc.property(
        fc.constantFrom("GET", "POST", "PUT", "DELETE"),
        fc.stringMatching(/^[a-z]{1,8}$/),
        fc.array(fc.tuple(fc.stringMatching(/^[A-Za-z][A-Za-z-]{0,10}$/), word), { maxLength: 3 }),
        fc.option(word, { nil: undefined }),
        (method, path, headers, body) => {
          const r = { method, url: `https://x.io/${path}`, headers, body: method === "GET" ? undefined : body };
          const back = parseCurl(toCurl(r));
          expect(back.url).toBe(r.url);
          expect(back.body).toBe(r.body);
          expect(back.headers.slice(0, headers.length)).toEqual(headers.map(([k, v]) => [k, v.trim()]));
          expect(back.method).toBe(method === "POST" && r.body === undefined ? "POST" : method);
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe("two-way converters round-trip (fast-check, 200 runs)", () => {
  it("NDJSON", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.jsonValue({ maxDepth: 2 }), { minLength: 1, maxLength: 5 }), async (arr) => {
        const lines = await run("ndjson-json-lines-converter", JSON.stringify(arr), { mode: "to-ndjson" });
        expect(JSON.parse(await run("ndjson-json-lines-converter", lines, { mode: "to-json" }))).toEqual(
          JSON.parse(JSON.stringify(arr)),
        );
      }),
      { numRuns: 200 },
    );
  });

  it("TOML ↔ JSON", async () => {
    const key = fc.stringMatching(/^[a-z][a-z0-9_]{0,8}$/);
    const leaf = fc.oneof(
      fc.string({ maxLength: 20 }),
      fc.integer(),
      fc.boolean(),
      fc.double({ noNaN: true, noDefaultInfinity: true, min: -1e9, max: 1e9 }),
    );
    const obj: fc.Arbitrary<Record<string, unknown>> = fc.letrec((tie) => ({
      o: fc.dictionary(key, fc.oneof({ depthSize: "small" }, leaf, fc.array(leaf, { maxLength: 3 }), tie("o")), {
        maxKeys: 4,
      }),
    })).o as fc.Arbitrary<Record<string, unknown>>;
    await fc.assert(
      fc.asyncProperty(obj, async (o) => {
        const toml = await run("toml-json", JSON.stringify(o), { mode: "to-toml" });
        expect(JSON.parse((await run("toml-json", toml || "", { mode: "to-json" })) || "{}")).toEqual(
          JSON.parse(JSON.stringify(o)),
        );
      }),
      { numRuns: 200 },
    );
  });

  it("JSON → XML → JSON (strings)", async () => {
    const name = fc.constantFrom("a", "b", "item", "x_y");
    // XML → JSON trims text, so no leading or trailing spaces here.
    const text = fc.stringMatching(/^[A-Za-z0-9<>&"']([A-Za-z0-9<>&"' ]{0,10}[A-Za-z0-9<>&"'])?$/);
    const node: fc.Arbitrary<unknown> = fc.letrec((tie) => ({
      n: fc.oneof(
        { depthSize: "small" },
        text,
        fc.array(text, { minLength: 2, maxLength: 3 }),
        fc.dictionary(name, tie("n"), { minKeys: 1, maxKeys: 3 }),
      ),
    })).n;
    // A list can't be the root: XML has exactly one root element, so the tool wraps it.
    await fc.assert(
      fc.asyncProperty(
        node.filter((v) => !Array.isArray(v)),
        async (v) => {
          const src = { root: v };
          const xml = await run("json-xml", JSON.stringify(src), { mode: "to-xml" });
          expect(JSON.parse(await run("json-xml", xml, { mode: "to-json" }))).toEqual(src);
        },
      ),
      { numRuns: 200 },
    );
  });

  it("number bases", () => {
    fc.assert(
      fc.property(fc.bigInt({ min: -(2n ** 200n), max: 2n ** 200n }), fc.integer({ min: 2, max: 36 }), (n, b) => {
        expect(parseBase(n.toString(b), b)).toBe(n);
      }),
      { numRuns: 200 },
    );
  });

  it("IPv4 and IPv6", () => {
    fc.assert(
      fc.property(fc.ipV4(), fc.ipV6(), (v4, v6) => {
        expect(formatV4(parseV4(v4))).toBe(v4);
        expect(parseV4(String(parseV4(v4)))).toBe(parseV4(v4));
        const n = parseV6(v6);
        expect(parseV6(compressV6(n))).toBe(n);
      }),
      { numRuns: 200 },
    );
  });

  it("text encodings", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ unit: "grapheme", maxLength: 40 }),
        fc.constantFrom("utf-8", "utf-16le", "utf-16be"),
        async (s, enc) => {
          const hex = await run("text-encoding-converter-utf-8-latin-1-utf-16", s, { mode: "encode", enc });
          if (!s) return;
          expect(await run("text-encoding-converter-utf-8-latin-1-utf-16", hex, { mode: "decode", enc })).toBe(s);
        },
      ),
      { numRuns: 200 },
    );
  });

  it("docker: Compose → run → Compose keeps the service", async () => {
    const compose =
      "services:\n  web:\n    image: nginx:1.27\n    container_name: web\n    ports:\n      - 8080:80\n    environment:\n      - TZ=UTC\n    restart: always\n    command:\n      - nginx\n      - -g\n      - daemon off;";
    const runCmd = await run("docker-run-compose", compose, { mode: "to-run" });
    expect(await run("docker-run-compose", runCmd, { mode: "to-compose" })).toBe(compose);
  });
});
