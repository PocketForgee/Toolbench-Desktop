import type { Stat, ToolDef } from "../../core/types";

type Opt = { group: string };

const GROUPS = [
  "Smileys & Emotion",
  "People & Body",
  "Animals & Nature",
  "Food & Drink",
  "Travel & Places",
  "Activities",
  "Objects",
  "Symbols",
  "Flags",
];
let data: Promise<[emoji: string, name: string, group: string][]> | undefined;
const load = () =>
  (data ??= import("../../data/emoji.txt?raw").then(({ default: t }) =>
    t.split("\n").map((l) => l.split("\t") as [string, string, string]),
  ));

const def: ToolDef<string, Stat[], Opt> = {
  id: "emoji-picker-and-search",
  name: "Emoji Picker & Search",
  category: "Text & writing",
  template: "text",
  keywords: ["emoji search", "find emoji", "emoji keyboard", "copy emoji", "emoji list", "emoji meaning"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Search all 1,885 standard emoji (Unicode 15.1) by name, like heart, rocket or tea, and tap one to copy it. Older phones may show a box for the newest ones.",
  options: {
    defaults: { group: "Smileys & Emotion" },
    fields: [{ key: "group", label: "Group", type: "chips", choices: GROUPS.map((g) => [g, g] as [string, string]) }],
  },
  async run(q, o) {
    const all = await load();
    const words = q.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const group = GROUPS.includes(String(o.group)) ? o.group : GROUPS[0];
    const hits = words.length
      ? all.filter(
          ([e, name]) =>
            e === q.trim() ||
            words.every((w) =>
              name
                .toLocaleLowerCase()
                .split(/[\s:,-]+/)
                .some((p) => p.startsWith(w)),
            ),
        )
      : all.filter(([, , g]) => g === group);
    return hits.slice(0, 300).map(([e, name]) => ({ label: name, value: e }));
  },
  examples: [
    { name: "search rocket", input: "rocket", expect: [{ label: "rocket", value: "🚀" }] },
    { name: "edge: two words", input: "red heart", expect: (r) => r.some((x) => x.value === "❤️") },
    {
      name: "edge: empty search lists a group",
      input: "",
      opts: { group: "Flags" },
      expect: (r) => r.length > 200 && r.some((x) => x.value === "🇮🇳"),
    },
    { name: "edge: nothing matches", input: "zzqx", expect: [] },
  ],
};
export default def;
