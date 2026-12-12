import { memFile, readAll } from "../../core/bytes";
import { ToolError, type ByteFile, type ToolDef } from "../../core/types";
import { imageSize } from "../_lib/imgsize";
import { pngHead } from "./image-dimensions";

type Opt = { as: "data" | "raw" | "css" | "html" | "markdown" };

const MIME: [RegExp, string][] = [
  [/^JPEG/, "image/jpeg"],
  [/^PNG/, "image/png"],
  [/^GIF/, "image/gif"],
  [/^WebP/, "image/webp"],
  [/^BMP/, "image/bmp"],
  [/^ICO/, "image/x-icon"],
  [/^TIFF/, "image/tiff"],
  [/^AVIF/, "image/avif"],
  [/^SVG/, "image/svg+xml"],
];

export function toBase64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

export function encodeImage(b: Uint8Array, name: string, as: Opt["as"]): string {
  const info = imageSize(b);
  const mime = info && MIME.find(([re]) => re.test(info.format))?.[1];
  if (!mime) throw new ToolError("Not a picture. Pick JPG, PNG, GIF, WebP, SVG, BMP, ICO, TIFF or AVIF.");
  const data = `data:${mime};base64,${toBase64(b)}`;
  const alt = name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
  switch (as) {
    case "raw":
      return toBase64(b);
    case "css":
      return `background-image: url("${data}");`;
    case "html":
      return `<img src="${data}" width="${info.width}" height="${info.height}" alt="${alt.replace(/"/g, "&quot;")}">`;
    case "markdown":
      return `![${alt}](${data})`;
    default:
      return data;
  }
}

const def: ToolDef<ByteFile, string, Opt> = {
  id: "image-to-base64",
  name: "Image to Base64",
  category: "Images",
  template: "inspect",
  keywords: ["image to base64", "data uri", "embed image in css", "inline image html", "base64 encode picture"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Turns a picture into Base64 text you can paste into HTML, CSS, JSON or Markdown, so the image travels inside the code. Best for icons and small images: Base64 is a third bigger than the file.",
  inspect: {
    accept: ["image/*"],
    exts: ["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp", "ico", "tif", "tiff", "avif"],
    hint: "A picture, ideally small (an icon or a logo).",
  },
  options: {
    defaults: { as: "data" },
    fields: [
      {
        key: "as",
        label: "Give me",
        type: "select",
        choices: [
          ["data", "Data URI"],
          ["raw", "Plain Base64"],
          ["css", "CSS background"],
          ["html", "HTML <img> tag"],
          ["markdown", "Markdown image"],
        ],
      },
    ],
  },
  async run(f, o) {
    return encodeImage(await readAll(f, 10 << 20, "picture"), f.name, o.as);
  },
  examples: [
    {
      name: "a PNG as a data URI",
      input: memFile("dot.png", pngHead(1, 1)),
      opts: { as: "data" },
      expect: (s) => s.startsWith("data:image/png;base64,iVBORw0KGgo"),
    },
    {
      name: "edge: an HTML tag carries the size and alt text from the name",
      input: memFile("company-logo.png", pngHead(64, 32)),
      opts: { as: "html" },
      expect: (s) =>
        s.startsWith('<img src="data:image/png;base64,') && s.endsWith('width="64" height="32" alt="company logo">'),
    },
    {
      name: "invalid: a text file is refused",
      input: memFile("a.txt", "plain words here"),
      opts: { as: "raw" },
      error: "Not a picture",
    },
  ],
};
export default def;
