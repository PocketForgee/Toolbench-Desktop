import type { ToolDef } from "../../core/types";
import { int, randomIndex } from "../_lib/random";

// The words of the standard passage (Cicero, de Finibus 1.10.32, as printers mangled it).
const WORDS = (
  "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua " +
  "enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in " +
  "reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa " +
  "qui officia deserunt mollit anim id est laborum pellentesque habitant morbi tristique senectus netus malesuada fames ac " +
  "turpis egestas vestibulum tortor quam feugiat vitae ultricies eget tempus nunc mattis mauris vel risus viverra accumsan " +
  "lacus vivamus arcu felis bibendum posuere urna nec tincidunt praesent semper blandit massa"
).split(" ");
const OPENING = "Lorem ipsum dolor sit amet, consectetur adipiscing elit";

type Opt = { unit: "paragraphs" | "sentences" | "words"; count: number; classic: boolean; html: boolean };

const word = () => WORDS[randomIndex(WORDS.length)]!;
const range = (a: number, b: number) => a + randomIndex(b - a + 1);

function sentence() {
  const n = range(6, 16);
  const w = Array.from({ length: n }, word);
  if (n > 9) w[range(3, n - 4)] += ",";
  const s = w.join(" ");
  return s[0]!.toUpperCase() + s.slice(1) + ".";
}
const paragraph = () => Array.from({ length: range(4, 7) }, sentence).join(" ");

const def: ToolDef<null, string, Opt> = {
  id: "lorem-ipsum",
  name: "Lorem Ipsum",
  category: "Text & writing",
  template: "generator",
  keywords: ["lorem ipsum", "placeholder text", "dummy text", "filler text", "mock copy"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about: "Placeholder text in paragraphs, sentences or words, optionally wrapped in <p> tags.",
  options: {
    defaults: { unit: "paragraphs", count: 3, classic: true, html: false },
    fields: [
      {
        key: "unit",
        label: "Make",
        type: "segmented",
        choices: [
          ["paragraphs", "Paragraphs"],
          ["sentences", "Sentences"],
          ["words", "Words"],
        ],
      },
      { key: "count", label: "How many", type: "number", min: 1, max: 1000 },
      { key: "classic", label: "Start with “Lorem ipsum dolor sit amet”", type: "toggle" },
      { key: "html", label: "Wrap paragraphs in <p>", type: "toggle" },
    ],
  },
  async run(_, o) {
    const unit = o.unit === "sentences" || o.unit === "words" ? o.unit : "paragraphs";
    const n = int(o.count, 1, unit === "words" ? 1000 : unit === "sentences" ? 200 : 50, 3);
    if (unit === "words") {
      const w = Array.from({ length: n }, word);
      if (o.classic !== false) w.splice(0, 5, ...["lorem", "ipsum", "dolor", "sit", "amet"].slice(0, n));
      const s = w.join(" ");
      return s[0]!.toUpperCase() + s.slice(1);
    }
    let parts = Array.from({ length: n }, unit === "sentences" ? sentence : paragraph);
    if (o.classic !== false) parts[0] = `${OPENING}. ${parts[0]!}`;
    if (unit === "sentences") return parts.join(" ");
    if (o.html === true) parts = parts.map((p) => `<p>${p}</p>`);
    return parts.join("\n\n");
  },
  examples: [
    {
      name: "3 paragraphs",
      input: null,
      expect: (s) =>
        s.startsWith("Lorem ipsum dolor sit amet, consectetur adipiscing elit. ") && s.split("\n\n").length === 3,
    },
    {
      name: "edge: 5 words exactly",
      input: null,
      opts: { unit: "words", count: 5 },
      expect: "Lorem ipsum dolor sit amet",
    },
    {
      name: "edge: HTML, not classic",
      input: null,
      opts: { count: 2, html: true, classic: false },
      expect: (s) =>
        /^<p>[A-Z][^<]+\.<\/p>\n\n<p>[A-Z][^<]+\.<\/p>$/.test(s) &&
        !s.startsWith("<p>Lorem ipsum dolor sit amet, consectetur"),
    },
  ],
};
export default def;
