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

export default citeTool("ieee", {
  id: "citation-generator-ieee",
  name: "Citation Generator (IEEE)",
  keywords: [
    "ieee citation generator",
    "ieee reference",
    "ieee format",
    "engineering citation",
    "numbered references",
    "ieee style",
  ],
  examples: [
    {
      name: "journal article",
      input: null,
      expect:
        "[1] J. D. Watson and F. H. C. Crick, “Molecular structure of nucleic acids,” Nature, vol. 171, no. 4356, pp. 737–738, Apr. 1953, doi: 10.1038/171737a0.\n\nIn text: [1]",
    },
    {
      name: "book",
      input: null,
      opts: BOOK,
      expect: "[1] S. Hawking, A Brief History of Time. Bantam Books, 1988.\n\nIn text: [1]",
    },
    {
      name: "web page",
      input: null,
      opts: WEB,
      expect:
        "[1] World Health Organization, “Malaria.” WHO. Accessed: Dec. 12, 2026. [Online]. Available: https://www.who.int/news-room/fact-sheets/detail/malaria\n\nIn text: [1]",
    },
    {
      name: "edge: seven authors",
      input: null,
      opts: { authors: "A, Ann\nB, Ben\nC, Cy\nD, Di\nE, Ed\nF, Fay\nG, Gus" },
      expect: (s) => s.startsWith("[1] A. A et al., “"),
    },
    { name: "invalid: no title", input: null, opts: { title: "" }, error: "Add the title" },
    { name: "invalid: date in words", input: null, opts: { date: "spring 2020" }, error: "publication date" },
  ],
});
