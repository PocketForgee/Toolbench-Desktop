import { ToolError, type ToolDef } from "../../core/types";

type Opt = { angle: string };

const EXACT: Record<number, [string, string, string]> = {
  0: ["0", "1", "0"],
  30: ["1/2", "√3/2", "√3/3"],
  45: ["√2/2", "√2/2", "1"],
  60: ["√3/2", "1/2", "√3"],
  90: ["1", "0", "undefined"],
};
const neg = (s: string) => (s === "0" || s === "undefined" ? s : `−${s}`);

/** "30", "30°", "pi/6", "π/4", "2π/3", "1.2 rad" → degrees. */
export function degreesIn(src: string) {
  const s = String(src ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace("π", "pi")
    .replace("−", "-");
  let m = /^(-?\d+(?:\.\d+)?)°?(?:deg)?$/.exec(s);
  if (m) return +m[1]!;
  m = /^(-?\d*(?:\.\d+)?)\*?pi(?:\/(\d+(?:\.\d+)?))?$/.exec(s);
  if (m) return ((m[1] === "" ? 1 : m[1] === "-" ? -1 : +m[1]!) * 180) / (m[2] ? +m[2] : 1);
  m = /^(-?\d+(?:\.\d+)?)rad$/.exec(s);
  if (m) return (+m[1]! * 180) / Math.PI;
  throw new ToolError(`Write an angle like 30, 135°, pi/6, 2π/3 or 1.2 rad ("${String(src).slice(0, 20)}").`);
}

/** Exact sin, cos, tan for multiples of 30° and 45°: the reference angle's values with the quadrant's signs. */
export function exact(deg: number): [string, string, string] | null {
  const d = ((deg % 360) + 360) % 360;
  if (Math.abs(d - Math.round(d)) > 1e-9) return null;
  const D = Math.round(d) % 360;
  if (D % 30 && D % 45) return null;
  const ref = D <= 90 ? D : D <= 180 ? 180 - D : D <= 270 ? D - 180 : 360 - D;
  const [s, c, t] = EXACT[ref]!;
  const sinNeg = D > 180;
  const cosNeg = D > 90 && D < 270;
  return [sinNeg ? neg(s) : s, cosNeg ? neg(c) : c, t === "undefined" ? t : sinNeg !== cosNeg ? neg(t) : t];
}

/** Radians as a multiple of π when it is a simple fraction: 150° → "5π/6". */
function piText(deg: number) {
  for (const q of [1, 2, 3, 4, 6, 12]) {
    const p = (deg * q) / 180;
    if (Math.abs(p - Math.round(p)) < 1e-9) {
      const n = Math.round(p);
      if (n === 0) return "0";
      return `${n === 1 ? "" : n === -1 ? "−" : String(n).replace("-", "−")}π${q === 1 ? "" : `/${q}`}`;
    }
  }
  return `${+((deg * Math.PI) / 180).toFixed(4)}`;
}

const f = (x: number) => (Math.abs(x) < 1e-12 ? "0" : String(+x.toFixed(4)).replace("-", "−"));

// Checks: 150° → 5π/6, sin 1/2, cos −√3/2, tan −√3/3; 270° → tan undefined; 1 rad → sin 0.8415.
const def: ToolDef<null, string, Opt> = {
  id: "unit-circle",
  name: "Unit Circle",
  category: "Student",
  template: "generator",
  image: { name: "unit-circle", scale: 2 },
  keywords: ["unit circle", "sin cos tan", "trig values", "radians to degrees", "exact trig values", "reference angle"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Any angle on the unit circle, drawn, with its sine, cosine and tangent (exact values like √3/2 for the special angles), radians, quadrant and reference angle.",
  options: {
    defaults: { angle: "150" },
    fields: [{ key: "angle", label: "Angle (degrees, or like pi/6 or 1.2 rad)", type: "text" }],
  },
  async run(_, o) {
    const deg = degreesIn(o.angle);
    if (Math.abs(deg) > 1e6) throw new ToolError("Use an angle within a million degrees.");
    const d = ((deg % 360) + 360) % 360;
    const rad = (deg * Math.PI) / 180;
    const [sn, cs] = [Math.sin(rad), Math.cos(rad)];
    const ex = exact(deg);
    const tan = Math.abs(cs) < 1e-12 ? "undefined" : f(sn / cs);
    const quad =
      d % 90 === 0
        ? d === 0
          ? "on the positive x-axis"
          : d === 90
            ? "on the positive y-axis"
            : d === 180
              ? "on the negative x-axis"
              : "on the negative y-axis"
        : `quadrant ${["I", "II", "III", "IV"][Math.floor(d / 90)]}`;
    const ref = d <= 90 ? d : d <= 180 ? 180 - d : d <= 270 ? d - 180 : 360 - d;
    const lines = [
      `${+deg.toFixed(4)}° = ${piText(deg)} rad`,
      `sin = ${ex ? `${ex[0]} ≈ ${f(sn)}` : f(sn)}`,
      `cos = ${ex ? `${ex[1]} ≈ ${f(cs)}` : f(cs)}`,
      `tan = ${ex && ex[2] !== "undefined" ? `${ex[2]} ≈ ${tan}` : tan}`,
      `${quad}, reference angle ${+ref.toFixed(4)}°`,
    ];
    // Drawing: radius 150 around (200, 200), y up.
    const [x, y] = [200 + 150 * cs, 200 - 150 * sn];
    const big = d > 180 ? 1 : 0;
    const arc =
      d === 0
        ? ""
        : `<path d="M240 200 A40 40 0 ${big} 0 ${200 + 40 * cs} ${200 - 40 * sn}" fill="none" stroke="#7c6fb0" stroke-width="2"/>`;
    const ticks = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330]
      .map((a) => {
        const r = (a * Math.PI) / 180;
        return `<circle cx="${200 + 150 * Math.cos(r)}" cy="${200 - 150 * Math.sin(r)}" r="3" fill="#2b2838"/><text x="${200 + 172 * Math.cos(r)}" y="${204 - 172 * Math.sin(r)}" text-anchor="middle" font-size="11">${a}°</text>`;
      })
      .join("");
    const text = lines
      .map(
        (l, i) =>
          `<text x="20" y="${428 + i * 22}" font-size="${i ? 15 : 17}"${i ? "" : ' font-weight="600"'}>${l}</text>`,
      )
      .join("");
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="${428 + lines.length * 22}" viewBox="0 0 400 ${428 + lines.length * 22}" font-family="Nunito, 'Segoe UI', sans-serif" fill="#2b2838">` +
      `<rect width="100%" height="100%" fill="#fffdf8"/>` +
      `<line x1="20" y1="200" x2="380" y2="200" stroke="#bbb"/><line x1="200" y1="20" x2="200" y2="380" stroke="#bbb"/>` +
      `<circle cx="200" cy="200" r="150" fill="none" stroke="#2b2838" stroke-width="2"/>${ticks}${arc}` +
      `<line x1="${x}" y1="${y}" x2="${x}" y2="200" stroke="#d9822b" stroke-width="2" stroke-dasharray="5 4"/>` +
      `<line x1="200" y1="200" x2="${x}" y2="200" stroke="#3b82c4" stroke-width="3"/>` +
      `<line x1="200" y1="200" x2="${x}" y2="${y}" stroke="#2b2838" stroke-width="2.5"/>` +
      `<circle cx="${x}" cy="${y}" r="6" fill="#e0565b"/>` +
      `<text x="${x + (cs >= 0 ? 10 : -10)}" y="${y + (sn >= 0 ? -10 : 20)}" text-anchor="${cs >= 0 ? "start" : "end"}" font-size="13">(${ex ? ex[1] : f(cs)}, ${ex ? ex[0] : f(sn)})</text>` +
      text +
      `</svg>`
    );
  },
  examples: [
    {
      name: "150 degrees",
      input: null,
      expect: (s) =>
        s.includes("150° = 5π/6 rad") &&
        s.includes("sin = 1/2 ≈ 0.5") &&
        s.includes("cos = −√3/2 ≈ −0.866") &&
        s.includes("tan = −√3/3 ≈ −0.5774") &&
        s.includes("quadrant II, reference angle 30°"),
    },
    {
      name: "pi/4",
      input: null,
      opts: { angle: "π/4" },
      expect: (s) => s.includes("45° = π/4 rad") && s.includes("tan = 1 ≈ 1"),
    },
    {
      name: "edge: 270° has no tangent",
      input: null,
      opts: { angle: "270" },
      expect: (s) =>
        s.includes("sin = −1 ≈ −1") && s.includes("tan = undefined") && s.includes("on the negative y-axis"),
    },
    { name: "edge: 1 radian", input: null, opts: { angle: "1 rad" }, expect: (s) => s.includes("sin = 0.8415") },
    { name: "invalid: words", input: null, opts: { angle: "ninety" }, error: "Write an angle" },
  ],
};
export default def;
