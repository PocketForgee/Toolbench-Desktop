import type { ToolDef } from "../../core/types";

// Unicode "fancy text": letters swapped for look-alike code points (Mathematical Alphanumeric
// Symbols, enclosed letters, small capitals). Characters a style has no form for pass through.

type Style = { label: string; map: (ch: string) => string };

/** A-Z, a-z (and 0-9 when the block has digits) from a run of code points, with the holes Unicode filled elsewhere. */
function block(
  upper: number,
  lower: number,
  digits?: number,
  holes: Record<string, number> = {},
): (ch: string) => string {
  return (ch) => {
    const hole = holes[ch];
    if (hole !== undefined) return String.fromCodePoint(hole);
    const c = ch.charCodeAt(0);
    if (ch.length === 1 && c >= 65 && c <= 90) return String.fromCodePoint(upper + c - 65);
    if (ch.length === 1 && c >= 97 && c <= 122) return String.fromCodePoint(lower + c - 97);
    if (digits !== undefined && ch.length === 1 && c >= 48 && c <= 57) return String.fromCodePoint(digits + c - 48);
    return ch;
  };
}

const SMALL_CAPS = "ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ";
const smallCaps = (ch: string) => {
  const c = ch.charCodeAt(0);
  return ch.length === 1 && c >= 97 && c <= 122 ? [...SMALL_CAPS][c - 97]! : ch;
};

const circled = (ch: string) => {
  const c = ch.charCodeAt(0);
  if (ch.length !== 1) return ch;
  if (c >= 65 && c <= 90) return String.fromCodePoint(0x24b6 + c - 65);
  if (c >= 97 && c <= 122) return String.fromCodePoint(0x24d0 + c - 97);
  if (c === 48) return "⓪";
  if (c >= 49 && c <= 57) return String.fromCodePoint(0x2460 + c - 49);
  return ch;
};

/** Letters only, capitals: the blocks have no small letters. */
const capsOnly = (base: number) => (ch: string) => {
  const c = ch.toUpperCase().charCodeAt(0);
  return ch.length === 1 && /[a-z]/i.test(ch) ? String.fromCodePoint(base + c - 65) : ch;
};

const combine = (mark: string) => (ch: string) => (/\s/.test(ch) ? ch : ch + mark);

export const STYLES = {
  bold: { label: "Bold", map: block(0x1d400, 0x1d41a, 0x1d7ce) },
  italic: { label: "Italic", map: block(0x1d434, 0x1d44e, undefined, { h: 0x210e }) },
  boldItalic: { label: "Bold italic", map: block(0x1d468, 0x1d482) },
  sans: { label: "Sans", map: block(0x1d5a0, 0x1d5ba, 0x1d7e2) },
  sansBold: { label: "Sans bold", map: block(0x1d5d4, 0x1d5ee, 0x1d7ec) },
  sansItalic: { label: "Sans italic", map: block(0x1d608, 0x1d622) },
  sansBoldItalic: { label: "Sans bold italic", map: block(0x1d63c, 0x1d656) },
  script: {
    label: "Script",
    map: block(0x1d49c, 0x1d4b6, undefined, {
      B: 0x212c,
      E: 0x2130,
      F: 0x2131,
      H: 0x210b,
      I: 0x2110,
      L: 0x2112,
      M: 0x2133,
      R: 0x211b,
      e: 0x212f,
      g: 0x210a,
      o: 0x2134,
    }),
  },
  boldScript: { label: "Bold script", map: block(0x1d4d0, 0x1d4ea) },
  fraktur: {
    label: "Gothic",
    map: block(0x1d504, 0x1d51e, undefined, { C: 0x212d, H: 0x210c, I: 0x2111, R: 0x211c, Z: 0x2128 }),
  },
  boldFraktur: { label: "Bold gothic", map: block(0x1d56c, 0x1d586) },
  doubleStruck: {
    label: "Outline",
    map: block(0x1d538, 0x1d552, 0x1d7d8, {
      C: 0x2102,
      H: 0x210d,
      N: 0x2115,
      P: 0x2119,
      Q: 0x211a,
      R: 0x211d,
      Z: 0x2124,
    }),
  },
  mono: { label: "Typewriter", map: block(0x1d670, 0x1d68a, 0x1d7f6) },
  wide: { label: "Wide", map: block(0xff21, 0xff41, 0xff10) },
  smallCaps: { label: "Small caps", map: smallCaps },
  bubble: { label: "Bubbles", map: circled },
  blackBubble: { label: "Black bubbles", map: capsOnly(0x1f150) },
  squares: { label: "Squares", map: capsOnly(0x1f130) },
  strike: { label: "Strikethrough", map: combine("̶") },
  underline: { label: "Underline", map: combine("̲") },
  slash: { label: "Slashed", map: combine("̸") },
} satisfies Record<string, Style>;

export type StyleId = keyof typeof STYLES;
export const isStyle = (s: unknown): s is StyleId => typeof s === "string" && Object.hasOwn(STYLES, s);

/** Per code point, so emoji and accented letters pass through whole. */
export const stylize = (text: string, id: StyleId) => Array.from(text, STYLES[id].map).join("");

// Turned 180°: each pair maps both ways, so flipping twice gives the text back.
const FLIP_PAIRS =
  "aɐ bq cɔ dp eǝ fɟ gƃ hɥ iᴉ jɾ kʞ mɯ nu rɹ tʇ vʌ wʍ yʎ A∀ Bꓭ CƆ Dꓷ EƎ FℲ G⅁ Jſ Kꓘ L˥ MW PԀ QΌ Rᴚ T⊥ U∩ VΛ Y⅄ 1Ɩ 2ᄅ 3Ɛ 4ㄣ 5ϛ 69 7ㄥ .˙ ,' \"„ ?¿ !¡ () [] {} <> _‾ &⅋ ;؛";
const FLIP = new Map<string, string>();
for (const p of FLIP_PAIRS.split(" ")) {
  const [a, b] = [...p] as [string, string];
  FLIP.set(a, b);
  FLIP.set(b, a);
}
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
export const flip = (text: string) =>
  Array.from(graphemes.segment(text), (g) => FLIP.get(g.segment) ?? g.segment)
    .reverse()
    .join("");

// Back to plain letters. NFKC folds the mathematical, enclosed and wide forms; the rest is by table.
const BACK = new Map<string, string>([
  ...[...SMALL_CAPS].map((c, i) => [c, String.fromCharCode(97 + i)] as [string, string]),
  ...Array.from(
    { length: 26 },
    (_, i) => [String.fromCodePoint(0x1f150 + i), String.fromCharCode(65 + i)] as [string, string],
  ),
]);
BACK.delete("x");
export const plain = (text: string) =>
  Array.from(text.replace(/[̶̸̲]/g, "").normalize("NFKC"), (c) => BACK.get(c) ?? c).join("");

/** One tool per family of styles: the text in, the first style out, the others a tap away. */
export function styleTool(t: {
  id: string;
  name: string;
  keywords: string[];
  about: string;
  styles: [StyleId, ...StyleId[]];
  examples: ToolDef<string, string, { style: string }>["examples"];
}): ToolDef<string, string, { style: string }> {
  return {
    id: t.id,
    name: t.name,
    category: "Text & writing",
    template: "text",
    keywords: t.keywords,
    io: { in: "text", out: "text" },
    platforms: ["windows", "android"],
    about: t.about,
    ...(t.styles.length > 1 && {
      options: {
        defaults: { style: t.styles[0] },
        fields: [
          {
            key: "style",
            label: "Style",
            type: "chips",
            choices: t.styles.map((s) => [s, STYLES[s].label] as [string, string]),
          },
        ],
      },
    }),
    async run(text, o) {
      const s = isStyle(o?.style) && t.styles.includes(o.style) ? o.style : t.styles[0];
      return stylize(text, s);
    },
    examples: t.examples,
  };
}
