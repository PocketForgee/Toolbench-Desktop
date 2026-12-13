// A maker tool: options in, one or more designs out, shown as an SVG and saved as PNG, SVG or a print PDF.
import type { Category, Example, OptionSchema, ToolDef } from "../../core/types";
import { designPdf, designsSvg, designSvg, printOf, withFont, type Design } from "./design";
import { safeName } from "./docpdf";

export function makerTool<Opt extends Record<string, unknown>>(m: {
  id: string;
  name: string;
  category: Category;
  keywords: string[];
  about: string;
  options: OptionSchema<Opt>;
  /** Front (and back) of the card or page. */
  designs(o: Opt): Design[];
  /** File name without extension. */
  file(o: Opt): string;
  /** PNG scale over 96 dpi; about 3 gives 300 dpi. */
  scale?: number;
  /** No PDF (a logo is a picture). */
  noPdf?: boolean;
  examples: Example<null, string, Opt>[];
}): ToolDef<null, string, Opt> {
  return {
    id: m.id,
    name: m.name,
    category: m.category,
    template: "generator",
    keywords: m.keywords,
    io: { in: "none", out: "text" },
    platforms: ["windows", "android"],
    about: m.about,
    options: m.options,
    image: { name: m.id, scale: m.scale ?? 3.125 },
    run: async (_, o) => {
      const ds = m.designs(o);
      return withFont(ds.length === 1 ? designSvg(ds[0]!) : designsSvg(ds));
    },
    ...(m.noPdf
      ? {}
      : { pdf: (_: string, o: Opt) => [designPdf(m.designs(o), safeName(m.file(o)) || m.id, printOf(o.print))] }),
    examples: m.examples,
  };
}
