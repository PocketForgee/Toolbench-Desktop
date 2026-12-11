// PHASE-03 batch 2: formatters are idempotent, format(format(x)) = format(x), and minifiers keep meaning:
// formatting the minified text gives the same result as formatting the original.
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { RunContext, ToolDef } from "../src/core/types";
import { formatXml, htmlMinify, parseXml } from "../src/tools/_lib/markup";
import { cssMinify, sqlMinify } from "../src/tools/_lib/minify";
import { prettify } from "../src/tools/_lib/prettier";
import { formatSql } from "../src/tools/developer/sql-formatter";

const mods = import.meta.glob<{ default: ToolDef<string, string, Record<string, unknown>> }>(
  ["../src/tools/developer/*.ts", "../src/tools/text/*.ts"],
  { eager: true },
);
const tool = (id: string) => Object.values(mods).find((m) => m.default.id === id)!.default;
const ctx = { signal: new AbortController().signal, progress: () => {}, engine: () => Promise.reject() } as RunContext;
const run = (id: string, s: string, o: Record<string, unknown> = {}) =>
  tool(id).run(s, { ...(tool(id).options?.defaults ?? {}), ...o }, ctx);

const SAMPLES: Record<string, string[]> = {
  "sql-formatter": [
    "select a, count(*) n from t where x in (1,2,3) group by a having count(*)>1 order by n desc limit 5",
    "insert into t (a,b) values (1,'x'),(2,'y'); update t set a=a+1 where b like 'x%';",
    "with c as (select * from t) select * from c left join d using (id)",
  ],
  "yaml-formatter": ["a:\n    b: 1\n    c: [1,2]\nd: |\n  text\n  more", "# c\n- x: 1\n  y: 2\n-   z: 3\n---\nk: v"],
  "xml-formatter": [
    '<?xml version="1.0"?><!-- top --><a x="1"><b>t</b><c><d/><e>u</e></c><f>mix <g>ed</g></f></a>',
    "<r>\n\n   <i>1</i>   <i>2</i>\n</r>",
  ],
  "html-formatter": [
    "<!doctype html><html><head><title>T</title></head><body><div class=a><p>Hi <b>there</b></p><ul><li>1<li>2</ul></div></body></html>",
    "<section><h1>A</h1><img src=x alt=y><table><tr><td>1</td></tr></table></section>",
  ],
  "css-formatter": [
    "a{color:red}b,i{margin:0 auto;padding:1px 2px}@media (min-width:600px){a{x:y}}",
    ".a > .b ~ .c + .d{z:1}",
  ],
  "markdown-formatter": [
    "# A\n\nSome *text*\n\n1. one\n1. two\n\n```js\nlet x=1\n```",
    "|a|b|\n|-|-|\n|1|2|\n\n> quote",
  ],
  "graphql-formatter": ["query Q($id:ID!){node(id:$id){...on User{name}}}", "type A{b(c:Int=1):[D!]!}"],
  "javascript-beautifier": [
    "const f=(a,b)=>{return a?b:{x:1,y:[1,2]}};class C extends D{m(){super.m()}}",
    "async function g(){for await(const x of y){if(x)break}}",
  ],
};

describe("formatters are idempotent", () => {
  for (const [id, list] of Object.entries(SAMPLES))
    it.each(list)(`${id}: %s`, async (src) => {
      const once = await run(id, src);
      expect(await run(id, once)).toBe(once);
    });
});

const noBlank = (s: string) => s.replace(/\n\s*\n/g, "\n");

describe("minifiers keep meaning", () => {
  const css = [
    "a { color : red ; margin: 0  auto ; }\n\n b > i , .c :hover { x : y }",
    '@media screen and (min-width : 600px) { .a { content: "a  b"; background: url(x.png) } }',
    '.x { width: calc(100% - 2px); grid-template-areas: "a b" ; }',
  ];
  it.each(css)("css: %s", async (src) => {
    const min = cssMinify(src);
    expect(cssMinify(min)).toBe(min);
    expect(noBlank(await prettify(min, "css", { parser: "css" }))).toBe(
      noBlank(await prettify(src, "css", { parser: "css" })),
    );
  });

  const sql = [
    "SELECT a ,\n b FROM  t\n WHERE x = 'a  b' AND y IN ( 1 , 2 )",
    "select count ( * ) as n from t group by a ; select 1",
    "UPDATE t SET a = a - -1 WHERE b <> 'x'",
  ];
  it.each(sql)("sql: %s", async (src) => {
    const min = sqlMinify(src);
    expect(sqlMinify(min)).toBe(min);
    expect(await formatSql(min, {})).toBe(await formatSql(src, {}));
  });

  it("html minify is idempotent and keeps the text", async () => {
    const src = "<div>\n  <p>Hello   <b>big</b>\n world</p>\n  <pre> keep\n  this </pre>\n</div>";
    const min = htmlMinify(src);
    expect(htmlMinify(min)).toBe(min);
    expect(await run("strip-html-tags", min, { lines: false })).toBe(
      await run("strip-html-tags", src, { lines: false }),
    );
  });

  it("javascript minify computes the same", async () => {
    const progs = [
      "function fib(n){return n<2?n:fib(n-1)+fib(n-2)} return fib(15)",
      "const xs=[3,1,2]; let total=0; for (const x of xs.sort()) total = total*10 + x; return total",
      "const o={a:1,b:{c:[1,2,3]}}; return JSON.stringify(o) + typeof undefined",
    ];
    for (const p of progs) {
      const wrapped = `function main(){${p}}`;
      const min = await run("javascript-minifier", wrapped, { mangle: true });
      const call = (code: string) => new Function(`${code}; return main();`)() as unknown;
      expect(call(min)).toEqual(call(wrapped));
    }
  });
});

describe("xml (fast-check)", () => {
  const name = fc.constantFrom("a", "b", "item", "x:y", "n1");
  const text = fc.constantFrom("hi", "a &amp; b", "1 &lt; 2", "  spaced  ", "é");
  const tree: fc.Arbitrary<string> = fc.letrec((tie) => ({
    node: fc.oneof(
      { depthSize: "small" },
      fc.tuple(name, text).map(([n, t]) => `<${n}>${t}</${n}>`),
      name.map((n) => `<${n}/>`),
      fc
        .tuple(name, fc.array(tie("node") as fc.Arbitrary<string>, { maxLength: 4 }), fc.constantFrom("", "\n  ", " "))
        .map(([n, kids, ws]) => `<${n} k="v">${kids.join(ws)}</${n}>`),
    ),
  })).node;

  it("formatting keeps the document and is idempotent", () => {
    fc.assert(
      fc.property(tree, (src) => {
        const once = formatXml(src, "  ");
        expect(formatXml(once, "  ")).toBe(once);
        const a = parseXml(src).info;
        const b = parseXml(once).info;
        expect(b).toEqual(a);
      }),
      { numRuns: 200 },
    );
  });
});
