import type { ToolDef } from "../../core/types";
import { matrixSvg, qrMatrix, wifiPayload } from "../_lib/qr";

type Opt = { ssid: string; password: string; auth: string; hidden: boolean; caption: boolean };

// The WIFI: string Android (10+) and iOS (11+) cameras join from. Check: "Home; net" with WPA → WIFI:T:WPA;S:Home\; net;P:…;;
const def: ToolDef<null, string, Opt> = {
  id: "wi-fi-qr-code",
  name: "Wi-Fi QR Code",
  category: "Utilities",
  template: "generator",
  image: { name: "wifi-qr", scale: 1 },
  keywords: [
    "wifi qr code",
    "share wifi password",
    "wi-fi qr",
    "guest wifi card",
    "join network qr",
    "wifi password qr",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A QR code guests scan with their phone camera to join your Wi-Fi without typing the password. Print it with the network name and password underneath.",
  options: {
    defaults: { ssid: "Home", password: "correct horse battery", auth: "WPA", hidden: false, caption: true },
    fields: [
      { key: "ssid", label: "Network name", type: "text" },
      {
        key: "auth",
        label: "Security",
        type: "segmented",
        choices: [
          ["WPA", "WPA/WPA2/WPA3"],
          ["WEP", "WEP"],
          ["nopass", "None"],
        ],
      },
      { key: "password", label: "Password", type: "text", when: (o) => o.auth !== "nopass" },
      { key: "hidden", label: "Hidden network", type: "toggle" },
      { key: "caption", label: "Print name and password under the code", type: "toggle" },
    ],
  },
  async run(_, o) {
    const ssid = String(o.ssid ?? "");
    const pw = String(o.password ?? "");
    const m = await qrMatrix(wifiPayload(ssid, pw, o.auth, o.hidden === true), "M");
    return matrixSvg(
      m,
      10,
      "#000000",
      "#ffffff",
      o.caption === true ? [`Wi-Fi: ${ssid}`, ...(o.auth === "nopass" ? [] : [`Password: ${pw}`])] : [],
    );
  },
  examples: [
    {
      name: "WPA network with caption",
      input: null,
      expect: (s) => s.includes("Wi-Fi: Home") && s.includes("Password: correct horse battery"),
    },
    {
      name: "open network",
      input: null,
      opts: { auth: "nopass", caption: true },
      expect: (s) => !s.includes("Password:"),
    },
    { name: "edge: no caption", input: null, opts: { caption: false }, expect: (s) => !s.includes("<text") },
    { name: "invalid: short WPA password", input: null, opts: { password: "short" }, error: "8 to 63" },
  ],
};
export default def;
