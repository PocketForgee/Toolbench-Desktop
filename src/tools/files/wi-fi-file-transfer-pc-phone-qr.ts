import type { ToolDef } from "../../core/types";

// A studio: src/studios/wifi/WifiTransfer.tsx. The server is crates/engine/src/wifi.rs (tested there).
const def: ToolDef<null, null, Record<string, never>> = {
  id: "wi-fi-file-transfer-pc-phone-qr",
  name: "Wi-Fi File Transfer (PC ↔ phone, QR)",
  category: "Files",
  template: "studio",
  studio: () => import("../../studios/wifi/WifiTransfer"),
  keywords: [
    "send files to pc",
    "phone to computer",
    "transfer without cable",
    "share over wifi",
    "local file sharing",
    "qr transfer",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Move files between your phone and a computer on the same Wi-Fi, with no cable, app or account. Scan the code or type the address into the computer's browser: download what the phone shares, or drop files to send them to the phone. Nothing goes through the internet.",
  run: async () => null,
  examples: [
    { name: "the browser page lists shared files and takes uploads (engine wifi tests)", input: null },
    { name: "edge: an upload cut off midway leaves no half file", input: null },
    { name: "invalid: an address without the token gets nothing", input: null },
  ],
};
export default def;
