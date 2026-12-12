import { citeTool } from "../_lib/cite";

const BOOK = {
  kind: "book" as const,
  authors: "Hawking, Stephen",
  date: "1988",
  title: "A Brief History of Time",
  publisher: "Bantam Books",
  container: "",
  volume: "",
  issue: "",
  pages: "",
  doi: "",
};
const WEB = {
  kind: "website" as const,
  authors: "{World Health Organization}",
  date: "2023-07-31",
  title: "Malaria",
  container: "WHO",
  url: "https://www.who.int/news-room/fact-sheets/detail/malaria",
  accessed: "2026-12-12",
  volume: "",
  issue: "",
  pages: "",
  doi: "",
};

export default citeTool("chicago", {
  id: "citation-generator-chicago",
  name: "Citation Generator (Chicago)",
  keywords: [
    "chicago citation generator",
    "chicago bibliography",
    "chicago style",
    "notes and bibliography",
    "footnote citation",
    "turabian citation",
  ],
  examples: [
    {
      name: "journal article",
      input: null,
      expect:
        "Watson, James D., and Francis H. C. Crick. “Molecular structure of nucleic acids.” Nature 171, no. 4356 (April 1953): 737–738. https://doi.org/10.1038/171737a0.\n\nShort note: Watson and Crick, “Molecular structure of nucleic acids.”",
    },
    {
      name: "book",
      input: null,
      opts: BOOK,
      expect:
        "Hawking, Stephen. A Brief History of Time. Bantam Books, 1988.\n\nShort note: Hawking, A Brief History of Time.",
    },
    {
      name: "web page",
      input: null,
      opts: WEB,
      expect:
        "World Health Organization. “Malaria.” WHO. July 31, 2023. https://www.who.int/news-room/fact-sheets/detail/malaria.\n\nShort note: World Health Organization, “Malaria.”",
    },
    {
      name: "edge: seven authors",
      input: null,
      opts: { authors: "A, Ann\nB, Ben\nC, Cy\nD, Di\nE, Ed\nF, Fay\nG, Gus" },
      expect: (s) => s.startsWith("A, Ann, Ben B, Cy C, et al. “"),
    },
    { name: "invalid: no title", input: null, opts: { title: "" }, error: "Add the title" },
    { name: "invalid: date in words", input: null, opts: { date: "spring 2020" }, error: "publication date" },
  ],
});
