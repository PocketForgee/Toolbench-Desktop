import { invoke } from "@tauri-apps/api/core";

/** True inside the Tauri webview; false in a plain browser (vite dev, tests). */
export const inTauri = () => "__TAURI_INTERNALS__" in window;

export const engineVersion = () => invoke<string>("engine_version");

/** Android bridge check: "android 15 (sdk 35)" on a phone, "desktop" elsewhere. */
export const ping = () => invoke<{ platform: string }>("plugin:toolkit|ping").then((r) => r.platform);
