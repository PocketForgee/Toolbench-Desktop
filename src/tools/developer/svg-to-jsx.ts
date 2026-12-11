import { ToolError, type ToolDef } from "../../core/types";
import { attrsOf, isEl, parseXml, textOf, type El } from "../_lib/markup";

type Opt = { component: string; props: boolean };

const RENAME: Record<string, string> = {
  class: "className",
  for: "htmlFor",
  "xlink:href": "xlinkHref",
  "xml:space": "xmlSpace",
  "xml:lang": "xmlLang",
  "xmlns:xlink": "xmlnsXlink",
};

/** stroke-width → strokeWidth; data-*, aria-* and plain names stay. */
const jsxName = (a: string) =>
  RENAME[a] ?? (/^(data|aria)-/.test(a) ? a : a.replace(/[:-]([a-z])/g, (_, c: string) => c.toUpperCase()));

function styleObject(css: string) {
  const pairs = css
    .split(";")
    .map((d) => d.split(/:(.*)/s).map((x) => x.trim()))
    .filter(([k, v]) => k && v !== undefined && v !== "")
    .map(([k, v]) => {
      const key = k!.startsWith("--")
        ? JSON.stringify(k)
        : k!.replace(/^-ms-/, "ms-").replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
      return `${key}: ${JSON.stringify(v)}`;
    });
  return `{{ ${pairs.join(", ")} }}`;
}

const jsxText = (s: string) => s.replace(/[{}<>]/g, (c) => `{${JSON.stringify(c)}}`);

function toJsx(el: El, pad: string, root: boolean, props: boolean, out: string[]) {
  const attrs = attrsOf(el.open)
    .filter(([a]) => !/^xmlns:(?!xlink)/.test(a))
    .map(([a, v]) => (a === "style" ? `style=${styleObject(v)}` : `${jsxName(a)}=${JSON.stringify(v)}`));
  if (root && props) attrs.push("{...props}");
  const open = `<${el.open.name}${attrs.length ? " " + attrs.join(" ") : ""}`;
  const kids = el.kids.filter((k) => (isEl(k) ? true : (k.t === "text" || k.t === "cdata") && textOf(k).trim() !== ""));
  if (!kids.length) return void out.push(`${pad}${open} />`);
  const onlyText = kids.every((k) => !isEl(k));
  if (onlyText)
    return void out.push(
      `${pad}${open}>${jsxText(
        kids
          .map((k) => textOf(k as never))
          .join("")
          .trim(),
      )}</${el.open.name}>`,
    );
  out.push(`${pad}${open}>`);
  for (const k of kids) {
    if (isEl(k)) toJsx(k, pad + "  ", false, props, out);
    else out.push(`${pad}  ${jsxText(textOf(k).trim())}`);
  }
  out.push(`${pad}</${el.open.name}>`);
}

const def: ToolDef<string, string, Opt> = {
  id: "svg-to-jsx",
  name: "SVG to JSX",
  category: "Developer",
  template: "converter",
  keywords: ["svg", "jsx", "react", "component", "icon", "classname", "convert"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "SVG markup as a React component: camelCase attributes, style objects, comments dropped.",
  options: {
    defaults: { component: "Icon", props: true },
    fields: [
      {
        key: "component",
        label: "Component name",
        type: "text",
        placeholder: "Icon",
        hint: "Leave empty for bare JSX",
      },
      { key: "props", label: "Pass props to <svg>", type: "toggle" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const root = parseXml(text.trim()).nodes.find(isEl)!;
    if (root.open.name !== "svg") throw new ToolError(`This is <${root.open.name}>, not <svg>.`);
    const name = typeof o.component === "string" ? o.component.trim().replace(/[^\w$]/g, "") : "";
    const lines: string[] = [];
    toJsx(root, name ? "    " : "", true, name !== "" && o.props !== false, lines);
    if (!name) return lines.join("\n");
    const comp = /^[A-Z]/.test(name) ? name : name.charAt(0).toUpperCase() + name.slice(1);
    return `export function ${comp}(${o.props !== false ? "props" : ""}) {\n  return (\n${lines.join("\n")}\n  );\n}`;
  },
  examples: [
    {
      name: "an icon",
      input:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" class="i"><!-- c --><path stroke-width="2" fill-rule="evenodd" d="M4 4h16"/></svg>',
      expect:
        'export function Icon(props) {\n  return (\n    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="i" {...props}>\n      <path strokeWidth="2" fillRule="evenodd" d="M4 4h16" />\n    </svg>\n  );\n}',
    },
    {
      name: "edge: style, xlink and text, bare JSX",
      input:
        '<svg xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="#a" style="fill: red; stroke-width:2"/><text>a {b}</text></svg>',
      opts: { component: "" },
      expect:
        '<svg xmlnsXlink="http://www.w3.org/1999/xlink">\n  <use xlinkHref="#a" style={{ fill: "red", strokeWidth: "2" }} />\n  <text>a {"{"}b{"}"}</text>\n</svg>',
    },
    { name: "invalid: not SVG", input: "<div/>", error: "not <svg>" },
    { name: "invalid: broken markup", input: "<svg><g></svg>", error: "doesn't match" },
  ],
};
export default def;
