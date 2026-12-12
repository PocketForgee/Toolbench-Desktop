import { calc, num, buy, row } from "../_lib/calc";

type Opt = {
  len: number;
  span: number;
  rails: number;
  picket: number;
  gap: number;
  hole: number;
  depth: number;
  post: number;
};

// Sections = length ÷ post spacing (rounded up); posts = sections + 1; rails = sections × rails per section; pickets =
// length ÷ (picket width + gap). Concrete per post = π r² × depth − post square × depth. Cross-checks: 30 m at 2.4 m →
// 13 sections, 14 posts, 26 rails; 9 cm pickets with 1 cm gaps → 300; 30 cm holes 60 cm deep with 10 cm posts →
// 0.0364 m³ a post.
const def = calc<Opt>({
  id: "fence-calculator",
  name: "Fence Calculator",
  category: "Home & DIY",
  keywords: ["fence calculator", "fence posts", "pickets", "fence panels", "post spacing", "fence materials"],
  about: "Posts, panels or rails, pickets and post-hole concrete for a straight run of fence.",
  options: {
    defaults: { len: 30, span: 2.4, rails: 2, picket: 9, gap: 1, hole: 30, depth: 60, post: 10 },
    fields: [
      { key: "len", label: "Fence length", type: "number", min: 0.1, max: 100000, step: 0.1, unit: "m" },
      { key: "span", label: "Post spacing", type: "number", min: 0.3, max: 10, step: 0.05, unit: "m" },
      { key: "rails", label: "Rails per section", type: "number", min: 0, max: 6, step: 1 },
      { key: "picket", label: "Picket width (0 = panels)", type: "number", min: 0, max: 50, step: 0.5, unit: "cm" },
      { key: "gap", label: "Gap between pickets", type: "number", min: 0, max: 30, step: 0.5, unit: "cm" },
      { key: "hole", label: "Post hole diameter", type: "number", min: 5, max: 100, step: 1, unit: "cm" },
      { key: "depth", label: "Post hole depth", type: "number", min: 10, max: 300, step: 5, unit: "cm" },
      { key: "post", label: "Post size (square)", type: "number", min: 2, max: 40, step: 0.5, unit: "cm" },
    ],
  },
  async run(_, o) {
    const L = num(o.len, "Length", 0.1, 100000);
    const sections = buy(L / num(o.span, "Spacing", 0.3, 10));
    const posts = sections + 1;
    const pw = num(o.picket, "Picket width", 0, 50);
    const d = num(o.depth, "Hole depth", 10, 300) / 100;
    const r = num(o.hole, "Hole diameter", 5, 100) / 200;
    const p = num(o.post, "Post size", 2, 40) / 100;
    const conc = Math.max(0, Math.PI * r * r * d - p * p * d);
    return {
      primary: { label: "posts", value: String(posts) },
      rows: [
        [pw ? "Sections" : "Panels", String(sections)],
        ["Rails", String(sections * num(o.rails, "Rails", 0, 6))],
        ...(pw ? [["Pickets", String(buy((L * 100) / (pw + num(o.gap, "Gap", 0, 30))))] as [string, string]] : []),
        ["Concrete a post", `${conc.toFixed(4)} m³`],
        ["Concrete in all", `${(conc * posts).toFixed(3)} m³`],
      ],
      note: "Set holes a third of the post's above-ground height deep, and below the frost line where it freezes.",
    };
  },
  examples: [
    {
      name: "30 m at 2.4 m spacing",
      input: null,
      expect: (o) =>
        o.primary.value === "14" &&
        row(o, "Sections") === "13" &&
        row(o, "Rails") === "26" &&
        row(o, "Pickets") === "300",
    },
    { name: "concrete per post", input: null, expect: (o) => row(o, "Concrete a post") === "0.0364 m³" },
    {
      name: "edge: panels, no pickets",
      input: null,
      opts: { picket: 0, len: 18, span: 1.8 },
      expect: (o) => row(o, "Panels") === "10" && row(o, "Pickets") === undefined,
    },
    { name: "invalid: spacing 0", input: null, opts: { span: 0 }, error: "Spacing" },
  ],
});
export default def;
