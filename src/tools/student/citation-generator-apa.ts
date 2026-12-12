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

export default citeTool("apa", {
  id: "citation-generator-apa",
  name: "Citation Generator (APA)",
  keywords: [
    "apa citation generator",
    "apa 7 reference",
    "apa format",
    "reference list apa",
    "cite a journal article apa",
    "apa in-text citation",
  ],
  examples: [
    {
      name: "journal article",
      input: null,
      expect:
        "Watson, J. D., & Crick, F. H. C. (1953). Molecular structure of nucleic acids. Nature, 171(4356), 737–738. https://doi.org/10.1038/171737a0\n\nIn text: (Watson & Crick, 1953)",
    },
    {
      name: "book",
      input: null,
      opts: BOOK,
      expect: "Hawking, S. (1988). A Brief History of Time. Bantam Books.\n\nIn text: (Hawking, 1988)",
    },
    {
      name: "web page by an organisation",
      input: null,
      opts: WEB,
      expect:
        "World Health Organization. (2023, July 31). Malaria. WHO. https://www.who.int/news-room/fact-sheets/detail/malaria\n\nIn text: (World Health Organization, 2023)",
    },
    {
      name: "edge: no author, no date",
      input: null,
      opts: { ...BOOK, authors: "", date: "", title: "Beowulf", publisher: "Penguin" },
      expect: "Beowulf. (n.d.). Penguin.\n\nIn text: (Beowulf, n.d.)",
    },
    {
      name: "edge: three authors",
      input: null,
      opts: { authors: "Ada Lovelace\nAlan Turing\nGrace Hopper" },
      expect: (s) =>
        s.startsWith("Lovelace, A., Turing, A., & Hopper, G. (1953).") && s.endsWith("(Lovelace et al., 1953)"),
    },
    { name: "invalid: no title", input: null, opts: { title: "" }, error: "Add the title" },
    { name: "invalid: date in words", input: null, opts: { date: "spring 2020" }, error: "publication date" },
  ],
});
