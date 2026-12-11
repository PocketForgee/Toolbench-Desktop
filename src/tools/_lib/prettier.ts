// Prettier, loaded only when a formatter runs, with only the plugins that language needs.
import type { Options } from "prettier";
import { ToolError } from "../../core/types";

export type PrettyLang = "css" | "html" | "markdown" | "graphql" | "babel";

const PLUGINS: Record<PrettyLang, () => Promise<unknown>[]> = {
  css: () => [import("prettier/plugins/postcss")],
  // HTML formats its <style> and <script> blocks too.
  html: () => [
    import("prettier/plugins/html"),
    import("prettier/plugins/postcss"),
    import("prettier/plugins/babel"),
    import("prettier/plugins/estree"),
  ],
  markdown: () => [import("prettier/plugins/markdown")],
  graphql: () => [import("prettier/plugins/graphql")],
  babel: () => [import("prettier/plugins/babel"), import("prettier/plugins/estree")],
};

/** Turns a parser error into one plain line: "Line 3, column 7: Unexpected token". */
export function syntaxError(e: unknown): ToolError {
  if (e instanceof ToolError) return e;
  const raw = e instanceof Error ? e.message : String(e);
  const first = (raw.split("\n")[0] ?? raw).replace(/^\w*(Syntax)?Error:\s*/, "").trim();
  const loc = e as { loc?: { start?: { line: number; column: number } }; line?: number; col?: number };
  const at = first.match(/\s*\((\d+):(\d+)\)\s*$/);
  const line = loc.loc?.start?.line ?? loc.line ?? (at ? Number(at[1]) : undefined);
  const col = loc.loc?.start?.column ?? loc.col ?? (at ? Number(at[2]) : undefined);
  const msg = first.replace(/\s*\(\d+:\d+\)\s*$/, "") || "This can't be read";
  return new ToolError(line ? `Line ${line}, column ${col ?? 1}: ${msg}` : msg);
}

export async function prettify(code: string, lang: PrettyLang, opts: Options & { parser: string }) {
  const [{ format }, ...plugins] = await Promise.all([import("prettier/standalone"), ...PLUGINS[lang]()]);
  try {
    return await format(code, { ...opts, plugins: plugins as Options["plugins"] });
  } catch (e) {
    throw syntaxError(e);
  }
}

/** "2" | "4" | "tab" from a segmented option, tolerating anything else. */
export const indentOpts = (indent: unknown) =>
  indent === "tab"
    ? { useTabs: true, tabWidth: 2 }
    : { useTabs: false, tabWidth: indent === "4" || indent === 4 ? 4 : 2 };
export const indentString = (indent: unknown) =>
  indent === "tab" ? "\t" : indent === "4" || indent === 4 ? "    " : "  ";
