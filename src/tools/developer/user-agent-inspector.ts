import type { Stat, ToolDef } from "../../core/types";

const BOTS: [RegExp, string][] = [
  [/Googlebot/i, "Googlebot (Google Search)"],
  [/bingbot/i, "Bingbot (Bing)"],
  [/GPTBot/i, "GPTBot (OpenAI)"],
  [/ClaudeBot|Claude-User/i, "ClaudeBot (Anthropic)"],
  [/facebookexternalhit|meta-externalagent/i, "Meta link preview"],
  [/Twitterbot/i, "X link preview"],
  [/Slackbot/i, "Slack link preview"],
  [/WhatsApp/i, "WhatsApp link preview"],
  [/DuckDuckBot/i, "DuckDuckBot"],
  [/YandexBot/i, "YandexBot"],
  [/^curl\//i, "curl"],
  [/^Wget/i, "Wget"],
  [/python-requests|python-urllib|aiohttp/i, "Python script"],
  [/PostmanRuntime/i, "Postman"],
  [/HTTPie/i, "HTTPie"],
  [/bot|crawler|spider|slurp/i, "A crawler"],
];

const v = (re: RegExp, ua: string) => re.exec(ua)?.[1]?.replace(/_/g, ".");

function browser(ua: string): [string, string] {
  const tests: [RegExp, string, string][] = [
    [/EdgA?\/([\d.]+)/, "Microsoft Edge", "Blink"],
    [/EdgiOS\/([\d.]+)/, "Microsoft Edge", "WebKit"],
    [/OPR\/([\d.]+)/, "Opera", "Blink"],
    [/SamsungBrowser\/([\d.]+)/, "Samsung Internet", "Blink"],
    [/YaBrowser\/([\d.]+)/, "Yandex Browser", "Blink"],
    [/Vivaldi\/([\d.]+)/, "Vivaldi", "Blink"],
    [/UCBrowser\/([\d.]+)/, "UC Browser", "Blink"],
    [/FxiOS\/([\d.]+)/, "Firefox", "WebKit"],
    [/Firefox\/([\d.]+)/, "Firefox", "Gecko"],
    [/CriOS\/([\d.]+)/, "Chrome", "WebKit"],
    [/; wv\).*Chrome\/([\d.]+)/, "Android WebView", "Blink"],
    [/Chrome\/([\d.]+)/, "Chrome", "Blink"],
    [/Version\/([\d.]+).*Safari\//, "Safari", "WebKit"],
    [/(?:MSIE |rv:)([\d.]+).*Trident|Trident.*rv:([\d.]+)/, "Internet Explorer", "Trident"],
  ];
  for (const [re, name, engine] of tests) {
    const m = re.exec(ua);
    if (m) {
      const ver = (m[1] ?? m[2] ?? "").split(".")[0];
      return [ver ? `${name} ${ver}` : name, engine];
    }
  }
  return ["Unknown", /Gecko\//.test(ua) ? "Gecko" : /AppleWebKit/.test(ua) ? "WebKit" : "Unknown"];
}

function os(ua: string): string {
  const win: Record<string, string> = {
    "10.0": "Windows 10 or 11",
    "6.3": "Windows 8.1",
    "6.2": "Windows 8",
    "6.1": "Windows 7",
  };
  const nt = v(/Windows NT ([\d.]+)/, ua);
  if (nt) return win[nt] ?? `Windows NT ${nt}`;
  const ios = v(/(?:iPhone|CPU) OS ([\d_]+)/, ua);
  if (ios) return `${/iPad/.test(ua) ? "iPadOS" : "iOS"} ${ios}`;
  const and = v(/Android ([\d.]+)/, ua);
  if (and) return `Android ${and}`;
  if (/CrOS/.test(ua)) return "ChromeOS";
  const mac = v(/Mac OS X ([\d_.]+)/, ua);
  if (mac) return mac === "10.15.7" ? "macOS (10.15.7 is frozen: any recent version)" : `macOS ${mac}`;
  if (/Tizen/.test(ua)) return "Tizen";
  if (/Web0S/.test(ua)) return "webOS";
  if (/Linux/.test(ua)) return "Linux";
  return "Unknown";
}

function device(ua: string): string {
  if (/SMART-TV|SmartTV|Tizen|Web0S|AFT[A-Z]|CrKey|Roku/i.test(ua)) return "TV or streaming stick";
  if (/PlayStation|Xbox|Nintendo/i.test(ua)) return "Game console";
  if (/iPad|Tablet/i.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua))) return "Tablet";
  if (/Mobi|iPhone|iPod/.test(ua)) return "Phone";
  return "Desktop or laptop";
}

const def: ToolDef<string, Stat[]> = {
  id: "user-agent-inspector",
  name: "User-Agent Inspector",
  category: "Developer",
  template: "text",
  keywords: ["user agent", "ua string", "browser detect", "what browser", "parse user agent", "bot detection"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Reads a User-Agent string from logs or analytics and says which browser, engine, system and kind of device sent it, or which bot. Leave it empty to read this device's own.",
  async run(text) {
    const ua = text.trim() || (typeof navigator === "undefined" ? "" : navigator.userAgent);
    if (!ua) return [];
    const bot = BOTS.find(([re]) => re.test(ua))?.[1];
    const [name, engine] = browser(ua);
    const stats: Stat[] = bot ? [{ label: "Bot or tool", value: bot }] : [];
    stats.push(
      { label: "Browser", value: name },
      { label: "Engine", value: engine },
      { label: "System", value: os(ua) },
      { label: "Device", value: device(ua) },
    );
    const model = /Android [\d.]+; ([^;)]+?)(?: Build\/[^;)]*)?[;)]/.exec(ua)?.[1]?.trim();
    if (model && model !== "K" && !/^(wv|Mobile|[a-z]{2}-[a-z]{2})$/i.test(model))
      stats.push({ label: "Model", value: model });
    else if (model === "K") stats.push({ label: "Model", value: "Hidden (reduced User-Agent)" });
    return stats;
  },
  examples: [
    {
      name: "Chrome on Windows",
      input:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      expect: (s) => s.map((x) => x.value).join("|") === "Chrome 131|Blink|Windows 10 or 11|Desktop or laptop",
    },
    {
      name: "edge: Samsung phone and iPhone Safari",
      input:
        "Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A.231005.007) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36",
      expect: (s) => s.map((x) => x.value).join("|") === "Samsung Internet 25|Blink|Android 14|Phone|SM-S918B",
    },
    {
      name: "edge: a search bot",
      input: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      expect: (s) => s[0]!.value === "Googlebot (Google Search)",
    },
    {
      name: "edge: Chrome's reduced Android string",
      input:
        "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
      expect: (s) =>
        s.some((x) => x.value === "Hidden (reduced User-Agent)") && s.some((x) => x.value === "Android 10"),
    },
  ],
};
export default def;
