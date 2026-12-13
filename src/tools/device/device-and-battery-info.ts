import type { ToolDef } from "../../core/types";

// A studio: src/studios/device/DeviceInfo.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "device-and-battery-info",
  name: "Device & Battery Info",
  category: "Device",
  template: "studio",
  studio: () => import("../../studios/device/DeviceInfo"),
  keywords: ["device info", "battery info", "phone specs", "battery health", "ram and storage", "android version"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "See your phone's model, Android version and security patch, RAM and storage free, screen resolution and refresh rates, and the battery's charge, health, temperature and voltage. Copy it all in one tap.",
  run: async () => null,
  examples: [
    { name: "shows the model and battery", input: null },
    { name: "edge: on Windows shows what the app can see", input: null },
    { name: "invalid: nothing is sent anywhere", input: null },
  ],
};
export default def;
