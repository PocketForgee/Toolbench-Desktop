import type { ToolDef } from "../../core/types";

// A studio: src/studios/device/SensorViewer.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "sensor-viewer",
  name: "Sensor Viewer",
  category: "Device",
  template: "studio",
  studio: () => import("../../studios/device/SensorViewer"),
  keywords: ["sensor viewer", "phone sensors", "accelerometer", "gyroscope", "magnetometer", "light sensor"],
  io: { in: "none", out: "none" },
  platforms: ["android"],
  about:
    "List every sensor in the phone with its maker, range and power use, and tap one to watch its live values: accelerometer, gyroscope, magnetometer, light, pressure, proximity and more.",
  run: async () => null,
  examples: [
    { name: "lists the sensors", input: null },
    { name: "edge: live values update ten times a second", input: null },
    { name: "invalid: a missing sensor isn't listed", input: null },
  ],
};
export default def;
