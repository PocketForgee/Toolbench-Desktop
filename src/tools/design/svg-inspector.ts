import type { ToolDef } from "../../core/types";
import { attrsOf, isEl, textOf, type El } from "../_lib/markup";
import { size, svgRoot } from "./svg-viewer";

const COLOR_ATTRS = new Set(["fill", "stroke", "stop-color", "flood-color", "lighting-color", "color"]);

const def: ToolDef<string, string> = {
  id: "svg-inspector",
  name: "SVG Inspector",
  category: "Design",
  template: "text",
  keywords: ["svg inspector", "svg info", "svg colors", "svg security check", "svg elements", "analyze svg"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Looks inside an SVG: size and viewBox, elements by type, ids, every color used, fonts, embedded or linked images, and anything risky such as scripts, event handlers or javascript: links.",
  async run(src) {
    if (!src.trim()) return "";
    const { root, attrs } = svgRoot(src);
    const tags = new Map<string, number>();
    const ids: string[] = [];
    const colors = new Map<string, number>();
    const fonts = new Set<string>();
    const images: string[] = [];
    const risks: string[] = [];
    let paths = 0;
    const addColor = (v: string) => {
      const c = v.trim().toLowerCase();
      if (!c || c === "none" || c === "inherit" || c === "currentcolor" || c.startsWith("url(")) return;
      colors.set(c, (colors.get(c) ?? 0) + 1);
    };
    const walk = (e: El) => {
      const name = e.open.name;
      tags.set(name, (tags.get(name) ?? 0) + 1);
      if (name === "script") risks.push("a <script> element");
      if (name === "foreignObject") risks.push("<foreignObject>, which can hold HTML");
      for (const [k, v] of attrsOf(e.open)) {
        if (k === "id") ids.push(v);
        if (COLOR_ATTRS.has(k)) addColor(v);
        if (k === "style")
          for (const m of v.matchAll(/(?:^|;)\s*(fill|stroke|stop-color|color)\s*:\s*([^;]+)/gi)) addColor(m[2]!);
        if (k === "font-family") fonts.add(v.trim());
        if (k === "d") paths += (v.match(/[MmLlHhVvCcSsQqTtAaZz]/g) ?? []).length;
        if (/^on/i.test(k)) risks.push(`an event handler ${k}="…" on <${name}>`);
        if ((k === "href" || k === "xlink:href") && /^\s*javascript:/i.test(v))
          risks.push(`a javascript: link on <${name}>`);
        if ((k === "href" || k === "xlink:href") && name === "image")
          images.push(
            v.startsWith("data:")
              ? `embedded ${v.slice(5, v.indexOf(";"))}, ${Math.round((v.length * 3) / 4 / 1024)} KB`
              : `linked: ${v}`,
          );
        if ((k === "href" || k === "xlink:href") && /^https?:/i.test(v) && name !== "image" && name !== "a")
          risks.push(`an external reference to ${v}`);
      }
      for (const k of e.kids) {
        if (isEl(k)) walk(k);
        else if (name === "style") {
          const css = textOf(k);
          for (const m of css.matchAll(/(?:fill|stroke|stop-color|color)\s*:\s*([^;}]+)/gi)) addColor(m[1]!);
          for (const m of css.matchAll(/font-family\s*:\s*([^;}]+)/gi)) fonts.add(m[1]!.trim());
          if (/@import|url\(\s*['"]?https?:/i.test(css)) risks.push("CSS that loads something from the internet");
        }
      }
    };
    walk(root);
    const { w, h, viewBox } = size(attrs);
    const out = [
      `Size: ${w && h ? `${w} × ${h}` : "not set"}${viewBox ? `, viewBox ${viewBox.join(" ")}` : ""}`,
      `Elements (${[...tags.values()].reduce((a, b) => a + b, 0)}): ${[...tags]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([t, n]) => `${t} ${n}`)
        .join(", ")}`,
    ];
    if (paths) out.push(`Path commands: ${paths}`);
    out.push(
      `Colors (${colors.size}): ${
        colors.size
          ? [...colors]
              .sort((a, b) => b[1] - a[1])
              .map(([c, n]) => `${c}${n > 1 ? ` ×${n}` : ""}`)
              .join(", ")
          : "none set, black by default"
      }`,
    );
    if (ids.length) out.push(`ids (${ids.length}): ${ids.slice(0, 50).join(", ")}${ids.length > 50 ? ", …" : ""}`);
    if (fonts.size)
      out.push(`Fonts: ${[...fonts].join(" | ")} (the viewer needs them installed, or convert text to paths)`);
    if (images.length) out.push(`Images: ${images.join("; ")}`);
    out.push(
      risks.length
        ? `Risky content:\n${[...new Set(risks)].map((r) => `- ${r}`).join("\n")}\nDon't put this SVG on a website as is; open it only as an image.`
        : "Safety: no scripts, event handlers or external references.",
    );
    return out.join("\n");
  },
  examples: [
    {
      name: "an icon with two colors",
      input:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle id="dot" cx="12" cy="12" r="10" fill="#E11D48"/><path d="M8 12h8M12 8v8" stroke="#fff" style="fill:none"/></svg>',
      expect:
        "Size: 24 × 24, viewBox 0 0 24 24\nElements (3): circle 1, path 1, svg 1\nPath commands: 4\nColors (2): #e11d48, #fff\nids (1): dot\nSafety: no scripts, event handlers or external references.",
    },
    {
      name: "edge: scripts and handlers are flagged",
      input:
        '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><a href="javascript:x()"><text font-family="Comic Sans MS">hi</text></a></svg>',
      expect: (s) =>
        s.includes("- a <script> element") &&
        s.includes('- an event handler onload="…" on <svg>') &&
        s.includes("javascript: link") &&
        s.includes("Fonts: Comic Sans MS"),
    },
    {
      name: "edge: colors from a style sheet",
      input: "<svg><style>.a{fill:red}.b{stroke: blue}</style></svg>",
      expect: (s) => s.includes("Colors (2): red, blue"),
    },
    { name: "invalid: not svg", input: "<root/>", error: "root isn't <svg>" },
  ],
};
export default def;
