import { ToolError, type ToolDef } from "../../core/types";

type Opt = {
  name: string;
  shortName: string;
  description: string;
  startUrl: string;
  display: "standalone" | "fullscreen" | "minimal-ui" | "browser";
  orientation: "any" | "portrait" | "landscape";
  theme: string;
  background: string;
  icon: string;
  maskable: boolean;
};

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

const def: ToolDef<null, string, Opt> = {
  id: "web-app-manifest-generator",
  name: "Web App Manifest Generator",
  category: "Developer",
  template: "generator",
  keywords: ["manifest.json", "pwa", "web manifest", "add to home screen", "installable app", "app icons"],
  io: { in: "none", out: "json" },
  platforms: ["windows", "android"],
  about:
    "Writes manifest.webmanifest for an installable web app (PWA): names, start page, display mode, colors and the 192 and 512 px icons Chrome needs, plus a maskable icon for Android.",
  options: {
    defaults: {
      name: "Toolbench",
      shortName: "Toolbench",
      description: "",
      startUrl: "/",
      display: "standalone",
      orientation: "any",
      theme: "#2b2838",
      background: "#f7f2e8",
      icon: "/icons/icon",
      maskable: true,
    },
    fields: [
      { key: "name", label: "App name", type: "text" },
      {
        key: "shortName",
        label: "Short name",
        type: "text",
        hint: "Under the home screen icon: 12 characters or fewer",
      },
      { key: "description", label: "Description (optional)", type: "text" },
      { key: "startUrl", label: "Start page", type: "text", placeholder: "/" },
      {
        key: "display",
        label: "Opens as",
        type: "select",
        choices: [
          ["standalone", "App window (standalone)"],
          ["fullscreen", "Full screen"],
          ["minimal-ui", "Minimal browser bar"],
          ["browser", "Normal browser tab"],
        ],
      },
      {
        key: "orientation",
        label: "Orientation",
        type: "segmented",
        choices: [
          ["any", "Any"],
          ["portrait", "Portrait"],
          ["landscape", "Landscape"],
        ],
      },
      { key: "theme", label: "Theme color (title bar)", type: "text", placeholder: "#2b2838" },
      { key: "background", label: "Background color (splash screen)", type: "text", placeholder: "#ffffff" },
      {
        key: "icon",
        label: "Icon files start with",
        type: "text",
        hint: "/icons/icon gives /icons/icon-192.png and -512.png",
      },
      { key: "maskable", label: "Add a maskable icon for Android", type: "toggle" },
    ],
  },
  async run(_, o) {
    const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
    const name = str(o.name);
    if (!name) throw new ToolError("Enter the app name.");
    const short = str(o.shortName) || (name.length <= 12 ? name : "");
    if (!short) throw new ToolError("Add a short name of 12 characters or fewer for the home screen.");
    for (const [k, label] of [
      ["theme", "theme"],
      ["background", "background"],
    ] as const)
      if (!HEX.test(str(o[k]))) throw new ToolError(`Write the ${label} color as hex, like #1a73e8.`);
    const start = str(o.startUrl) || "/";
    if (/\s/.test(start)) throw new ToolError("The start page can't contain spaces.");
    const icon = str(o.icon).replace(/\.png$/i, "");
    if (!icon) throw new ToolError("Enter where the icons are, like /icons/icon.");
    const png = (size: number, extra = "") => ({
      src: `${icon}${extra}-${size}.png`,
      sizes: `${size}x${size}`,
      type: "image/png",
    });
    const m = {
      name,
      short_name: short,
      ...(str(o.description) ? { description: str(o.description) } : {}),
      start_url: start,
      scope: "/",
      display: ["standalone", "fullscreen", "minimal-ui", "browser"].includes(o.display) ? o.display : "standalone",
      ...(o.orientation === "portrait" || o.orientation === "landscape" ? { orientation: o.orientation } : {}),
      theme_color: str(o.theme).toLowerCase(),
      background_color: str(o.background).toLowerCase(),
      icons: [png(192), png(512), ...(o.maskable === false ? [] : [{ ...png(512, "-maskable"), purpose: "maskable" }])],
    };
    return JSON.stringify(m, null, 2);
  },
  examples: [
    {
      name: "an installable app",
      input: null,
      expect: (s) => {
        const m = JSON.parse(s);
        return (
          m.short_name === "Toolbench" &&
          m.icons.length === 3 &&
          m.icons[2].src === "/icons/icon-maskable-512.png" &&
          !("orientation" in m)
        );
      },
    },
    {
      name: "edge: a short name falls back to the name, portrait, no maskable",
      input: null,
      opts: {
        name: "Notes",
        shortName: "",
        orientation: "portrait",
        maskable: false,
        theme: "#ABC",
        icon: "/a/logo.png",
      },
      expect: (s) => {
        const m = JSON.parse(s);
        return (
          m.short_name === "Notes" &&
          m.orientation === "portrait" &&
          m.theme_color === "#abc" &&
          m.icons[0].src === "/a/logo-192.png" &&
          m.icons.length === 2
        );
      },
    },
    {
      name: "invalid: a long name and no short name",
      input: null,
      opts: { name: "Toolbench: All-in-One Tools", shortName: "" },
      error: "short name",
    },
    { name: "invalid: color by name", input: null, opts: { theme: "blue" }, error: "as hex" },
  ],
};
export default def;
