import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "pdf-word-counter",
  name: "PDF Word Counter",
  keywords: ["pdf word count", "count words in pdf", "pdf character count", "how long is this pdf", "reading time pdf"],
  about:
    "Count the words and characters in a PDF, page by page, with reading and speaking times. Chinese, Japanese and Korean characters count one word each.",
  out: "text",
  op: () => ({ op: "words" }),
  checks: [
    "'Hello, world \u2014 it's 2026!' counts 4 words (engine test words_and_search_count_like_people)",
    "edge: pages with no text are counted and named",
    "invalid: a locked PDF asks for Unlock PDF first",
  ],
});
