import type { ToolDef } from "../../core/types";

type Opt = { to: "whatsapp" | "plain" };

/** Markdown (from docs, ChatGPT, Notion) to WhatsApp's own marks: *bold* _italic_ ~strike~ `code`. */
function toWhatsApp(md: string) {
  const keep: string[] = [];
  const hold = (s: string) => `\uE000${keep.push(s) - 1}\uE000`;
  let t = md.replace(/\r\n?/g, "\n");
  t = t.replace(/```[\s\S]*?```/g, hold).replace(/`[^`\n]+`/g, hold);
  t = t.replace(/^#{1,6}\s+(.+?)\s*#*$/gm, (_, h: string) => hold(`*${h.replace(/\*\*/g, "")}*`));
  const italic = (s: string) => s.replace(/(?<![\w*])\*(?=\S)([^*\n]+?)(?<=\S)\*(?![\w*])/g, "_$1_");
  t = t.replace(/(\*\*|__)(?=\S)([\s\S]+?)(?<=\S)\1/g, (_, __, x: string) => hold(`*${italic(x)}*`));
  t = italic(t);
  t = t.replace(/~~(?=\S)([\s\S]+?)(?<=\S)~~/g, "~$1~");
  t = t.replace(/!?\[([^\]]+)\]\(([^)\s]+)[^)]*\)/g, (_, txt: string, url: string) =>
    txt === url ? url : `${txt} (${url})`,
  );
  t = t.replace(/^(\s*)[*+]\s+/gm, "$1- ");
  t = t.replace(/^\s*([-*_])(\s*\1){2,}\s*$/gm, "———");
  // Restore held pieces; a held piece may hold another.
  for (let i = 0; i < 3; i++) t = t.replace(/\uE000(\d+)\uE000/g, (_, n: string) => keep[Number(n)]!);
  return t;
}

const toPlain = (t: string) =>
  t
    .replace(/```([\s\S]*?)```/g, "$1")
    .replace(/(^|[\s(])([*_~`])(?=\S)([^\n]*?\S)\2(?=[\s).,!?:;]|$)/gm, "$1$3")
    .replace(/(^|[\s(])([*_~`])(?=\S)([^\n]*?\S)\2(?=[\s).,!?:;]|$)/gm, "$1$3");

const def: ToolDef<string, string, Opt> = {
  id: "whatsapp-text-formatter",
  name: "WhatsApp Text Formatter",
  category: "Social",
  template: "text",
  keywords: [
    "whatsapp formatting",
    "whatsapp bold",
    "markdown to whatsapp",
    "whatsapp italic",
    "strikethrough whatsapp",
    "chatgpt to whatsapp",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Converts Markdown (from notes, docs or a chatbot) to WhatsApp's formatting: **bold** becomes *bold*, *italic* becomes _italic_, headings turn bold and links show their address. Or strip the marks for plain text.",
  options: {
    defaults: { to: "whatsapp" },
    fields: [
      {
        key: "to",
        label: "Make it",
        type: "segmented",
        choices: [
          ["whatsapp", "WhatsApp formatting"],
          ["plain", "Plain text"],
        ],
      },
    ],
  },
  async run(text, o) {
    return o.to === "plain" ? toPlain(text) : toWhatsApp(text);
  },
  examples: [
    {
      name: "Markdown notes",
      input: "## Plan\n**Meet** at *6pm*, ~~5pm~~.\n* bring `snacks`\nSee [the map](https://x.io/m)",
      expect: "*Plan*\n*Meet* at _6pm_, ~5pm~.\n- bring `snacks`\nSee the map (https://x.io/m)",
    },
    { name: "edge: bold with italic inside", input: "**very *big* deal**", expect: "*very _big_ deal*" },
    {
      name: "edge: WhatsApp marks to plain",
      input: "*Sale* _today_ ~only~ at 5*3",
      opts: { to: "plain" },
      expect: "Sale today only at 5*3",
    },
  ],
};
export default def;
