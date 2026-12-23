import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

export default tseslint.config(
  {
    ignores: [
      "dist",
      "target",
      "src-tauri",
      "crates",
      "android-plugin",
      "prototypes",
      "graphify-out",
      "build-plan",
      "context",
      "docs",
      "tools",
      ".taste-skill",
      ".shots",
      "node_modules",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  reactHooks.configs.flat["recommended-latest"] ?? reactHooks.configs["recommended-latest"],
  { languageOptions: { globals: { ...globals.browser } } },
  { files: ["scripts/**", "launch-video/tools/**", "*.config.*"], languageOptions: { globals: { ...globals.node } } },
);
