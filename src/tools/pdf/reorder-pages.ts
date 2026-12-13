import { pdfTool } from "../_lib/pdftool";

type Opt = { order: string };

export default pdfTool<Opt>({
  id: "reorder-pages",
  name: "Reorder Pages",
  keywords: ["reorder pdf pages", "rearrange pdf", "move pdf pages", "change page order", "sort pdf pages"],
  about:
    "Write the new order, like 3, 1, 2. Pages you leave out follow in their old order, so moving the last page to the front is just the last page's number.",
  options: {
    defaults: { order: "2, 1" },
    fields: [
      {
        key: "order",
        label: "New order",
        type: "text",
        placeholder: "3, 1, 2, 4-",
        hint: "Pages you don't list come after, in their old order.",
      },
    ],
  },
  op: (o) => ({ op: "pages", pages: o.order, rest: true, suffix: "-reordered" }),
  checks: [
    "3, 1 on five pages gives 3, 1, 2, 4, 5 (engine test pages_ops_keep_the_right_pages)",
    "edge: bookmarks and links still work, as no page is removed",
    "invalid: a page that doesn't exist says how many there are",
  ],
});
