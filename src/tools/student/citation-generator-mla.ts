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

export default citeTool("mla", {
  id: "citation-generator-mla",
  name: "Citation Generator (MLA)",
  keywords: [
    "mla citation generator",
    "mla 9 works cited",
    "mla format",
    "works cited entry",
    "cite a website mla",
    "mla in-text citation",
  ],
  examples: [
    {
      name: "journal article",
      input: null,
      expect:
        "Watson, James D., and Francis H. C. Crick. “Molecular structure of nucleic acids.” Nature, vol. 171, no. 4356, 25 Apr. 1953, pp. 737–738, https://doi.org/10.1038/171737a0.\n\nIn text: (Watson and Crick 737)",
    },
    {
      name: "book",
      input: null,
      opts: BOOK,
      expect: "Hawking, Stephen. A Brief History of Time. Bantam Books, 1988.\n\nIn text: (Hawking)",
    },
    {
      name: "web page",
      input: null,
      opts: WEB,
      expect:
        "World Health Organization. “Malaria.” WHO, 31 July 2023, www.who.int/news-room/fact-sheets/detail/malaria. Accessed 12 Dec. 2026.\n\nIn text: (World Health Organization)",
    },
    {
      name: "edge: three authors",
      input: null,
      opts: { authors: "Ada Lovelace\nAlan Turing\nGrace Hopper" },
      expect: (s) => s.startsWith("Lovelace, Ada, et al. “") && s.endsWith("(Lovelace et al. 737)"),
    },
    { name: "invalid: no title", input: null, opts: { title: "" }, error: "Add the title" },
    { name: "invalid: date in words", input: null, opts: { date: "spring 2020" }, error: "publication date" },
  ],
});
