import { caseTool } from "../_lib/case";

export default caseTool({
  id: "title-case",
  name: "Title Case",
  to: "title",
  keywords: ["title case", "headline case", "capitalize words", "chicago style", "ap style"],
  about: "Headline capitals in Chicago style: small words like of, and, the stay lower unless first or last.",
  examples: [
    {
      name: "a headline",
      input: "the lord of the rings: the return of the king",
      expect: "The Lord of the Rings: The Return of the King",
    },
    {
      name: "edge: brand names and acronyms kept",
      input: "how NASA uses the iPhone",
      expect: "How NASA Uses the iPhone",
    },
    {
      name: "edge: hyphens, last word small",
      input: "a well-known place to go to",
      expect: "A Well-Known Place to Go To",
    },
  ],
});
