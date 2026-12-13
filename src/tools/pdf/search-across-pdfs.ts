import { need, pdfTool } from "../_lib/pdftool";

type Opt = { query: string; case: boolean; whole: boolean };

export default pdfTool<Opt>({
  id: "search-across-pdfs",
  name: "Search Across PDFs",
  keywords: ["search pdfs", "find text in many pdfs", "search inside pdf files", "pdf full text search", "grep pdf"],
  about: "Look for a word or phrase in many PDFs at once. Every match shows its file, page and the words around it.",
  out: "text",
  options: {
    defaults: { query: "", case: false, whole: false },
    fields: [
      { key: "query", label: "Look for", type: "text", placeholder: "A word or phrase" },
      { key: "case", label: "Match capitals", type: "toggle" },
      { key: "whole", label: "Whole words only", type: "toggle" },
    ],
  },
  op: (o) => ({ op: "search", query: need(o.query, "what to look for"), case: o.case, whole: o.whole }),
  checks: [
    "'cat' as a whole word finds 3 on 2 pages and skips 'category' (engine test words_and_search_count_like_people)",
    "edge: a phrase split over two lines is still found",
    "invalid: an empty search asks what to look for",
  ],
});
