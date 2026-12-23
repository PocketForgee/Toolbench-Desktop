/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import { pcWords } from "./src/core/pcwords";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { readFileSync } from "node:fs";
import process from "node:process";

// The Tauri CLI names the platform it builds for.
const windows = process.env.TAURI_ENV_PLATFORM === "windows";
/** On Windows the installer's version, which is also the one an update is compared with. */
const version = windows
  ? (JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8")) as { version: string }).version
  : (process.env.npm_package_version ?? "0.0.0");

const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(() => ({
  define: { __APP_VERSION__: JSON.stringify(version), __PC__: JSON.stringify(windows) },
  plugins: [
    // Only the Windows bundle gets the Windows wording.
    windows && {
      name: "pc-words",
      enforce: "pre" as const,
      transform: {
        filter: { id: /\/src\/.*\.(tsx?|json)$/ },
        handler: (code: string) => ({ code: pcWords(code), map: null }),
      },
    },
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
  ],

  // Zipping every file only to print its size takes longer than some builds.
  build: windows ? { reportCompressedSize: false } : {},

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    // 3. tell Vite to ignore watching `src-tauri` and the Rust workspace
    watch: { ignored: ["**/src-tauri/**", "**/crates/**", "**/target/**", "**/prototypes/**"] },
  },
  test: {
    include: ["tests/**/*.test.{ts,tsx}", "src/**/*.test.{ts,tsx}"],
  },
}));
