import type { ToolDef } from "../../core/types";

const def: ToolDef<null, string> = {
  id: "browser-info",
  name: "Browser Info",
  category: "Developer",
  template: "generator",
  keywords: [
    "browser info",
    "my user agent",
    "screen resolution",
    "device pixel ratio",
    "webview version",
    "what browser",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "What this app's web engine reports about itself: user agent, engine version, languages, screen size and pixel ratio, CPU cores, memory hint, time zone and supported features. Handy for bug reports.",
  async run() {
    const nav = (
      globalThis as {
        navigator?: Navigator & {
          deviceMemory?: number;
          userAgentData?: { brands?: { brand: string; version: string }[]; platform?: string; mobile?: boolean };
        };
      }
    ).navigator;
    const scr = (globalThis as { screen?: Screen }).screen;
    const win = globalThis as {
      devicePixelRatio?: number;
      innerWidth?: number;
      innerHeight?: number;
      matchMedia?: (q: string) => MediaQueryList;
    };
    const ua = nav?.userAgent ?? "unknown";
    const engine = /Chrome\/([\d.]+)/.exec(ua)?.[1] ?? /Edg\/([\d.]+)/.exec(ua)?.[1];
    const mq = (q: string) => (win.matchMedia ? (win.matchMedia(q).matches ? "yes" : "no") : "unknown");
    const lines: [string, string | undefined][] = [
      ["User agent", ua],
      ["Engine", engine ? `Chromium ${engine}` : undefined],
      ["Brands", nav?.userAgentData?.brands?.map((b) => `${b.brand} ${b.version}`).join(", ")],
      ["Platform", nav?.userAgentData?.platform ?? nav?.platform],
      ["Languages", nav?.languages?.join(", ") ?? nav?.language],
      ["Time zone", Intl.DateTimeFormat().resolvedOptions().timeZone],
      ["Screen", scr ? `${scr.width} × ${scr.height}, ${scr.colorDepth}-bit color` : undefined],
      ["Window", win.innerWidth ? `${win.innerWidth} × ${win.innerHeight}` : undefined],
      ["Pixel ratio", win.devicePixelRatio ? String(win.devicePixelRatio) : undefined],
      ["CPU cores", nav?.hardwareConcurrency ? String(nav.hardwareConcurrency) : undefined],
      ["Memory (rounded)", nav?.deviceMemory ? `${nav.deviceMemory} GB or more` : undefined],
      ["Touch points", nav?.maxTouchPoints !== undefined ? String(nav.maxTouchPoints) : undefined],
      ["Dark mode", mq("(prefers-color-scheme: dark)")],
      ["Reduced motion", mq("(prefers-reduced-motion: reduce)")],
      ["Online", nav ? (nav.onLine ? "yes" : "no") : undefined],
    ];
    return lines
      .filter(([, v]) => v !== undefined && v !== "unknown")
      .map(([k, v]) => `${k}: ${v}`)
      .join("\n");
  },
  examples: [
    { name: "reports the user agent", input: null, expect: (s) => s.startsWith("User agent: ") },
    { name: "edge: always has a time zone", input: null, expect: (s) => /\nTime zone: \S+/.test(s) },
    { name: "edge: never prints undefined", input: null, expect: (s) => !s.includes("undefined") },
  ],
};
export default def;
