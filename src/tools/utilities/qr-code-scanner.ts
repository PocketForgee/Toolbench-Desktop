import type { ToolDef } from "../../core/types";

// A studio: src/studios/QrScanner.tsx. Decoding is jsQR on the device; payload reading is _lib/qr.ts readPayload.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "qr-code-scanner",
  name: "QR Code Scanner",
  category: "Utilities",
  template: "studio",
  studio: () => import("../../studios/QrScanner"),
  keywords: [
    "qr scanner",
    "scan qr code",
    "qr reader",
    "read qr from image",
    "qr code from screenshot",
    "wifi qr scan",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Scan a QR code with the camera, or read one from a photo or screenshot. Wi-Fi codes show the network and password, contact cards show each field, links can be shared. Nothing is opened or sent automatically.",
  run: async () => null,
  examples: [
    { name: "Camera, point at a code: it stops and shows what the code holds", input: null },
    { name: "Pick photo, a screenshot of a Wi-Fi QR: network, password and security, each with Copy", input: null },
    { name: "edge: a photo without a code says to crop closer; a refused camera says how to allow it", input: null },
  ],
};
export default def;
