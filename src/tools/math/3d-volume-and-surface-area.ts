import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";

type Opt = {
  solid: string;
  s: number;
  l: number;
  w: number;
  h: number;
  r: number;
  big: number;
  ea: number;
  eb: number;
  ec: number;
};

const f = (x: number) => String(+x.toPrecision(8));
const is =
  (...ks: string[]) =>
  (o: Record<string, unknown>) =>
    ks.includes(o.solid as string);

// Ellipsoid surface by Knud Thomsen's formula (p = 1.6075, within about 1%). Checks: sphere r 3 → 113.09734 both;
// cone r 3, h 4 → 37.699112, 75.398224; square pyramid 4, h 3 → 16, 44.84441.
const def = calc<Opt>({
  id: "3d-volume-and-surface-area",
  name: "3D Volume & Surface Area",
  category: "Math",
  keywords: [
    "volume calculator",
    "surface area calculator",
    "volume of a cylinder",
    "volume of a cone",
    "sphere volume",
    "3d shapes",
  ],
  about:
    "Volume and surface area of cubes, boxes, spheres, hemispheres, cylinders, cones, square pyramids, tori and ellipsoids, with slant heights and diagonals.",
  options: {
    defaults: { solid: "cuboid", s: 3, l: 4, w: 3, h: 2, r: 3, big: 5, ea: 3, eb: 2, ec: 1 },
    fields: [
      {
        key: "solid",
        label: "Solid",
        type: "select",
        choices: [
          ["cube", "Cube"],
          ["cuboid", "Box (cuboid)"],
          ["sphere", "Sphere"],
          ["hemi", "Hemisphere"],
          ["cyl", "Cylinder"],
          ["cone", "Cone"],
          ["pyramid", "Square pyramid"],
          ["torus", "Torus (ring)"],
          ["ellipsoid", "Ellipsoid"],
        ],
      },
      { key: "s", label: "Side", type: "number", min: 0, max: 1e9, when: is("cube", "pyramid") },
      { key: "l", label: "Length", type: "number", min: 0, max: 1e9, when: is("cuboid") },
      { key: "w", label: "Width", type: "number", min: 0, max: 1e9, when: is("cuboid") },
      {
        key: "r",
        label: "Radius",
        type: "number",
        min: 0,
        max: 1e9,
        when: is("sphere", "hemi", "cyl", "cone", "torus"),
      },
      { key: "h", label: "Height", type: "number", min: 0, max: 1e9, when: is("cuboid", "cyl", "cone", "pyramid") },
      { key: "big", label: "Distance from centre to tube centre", type: "number", min: 0, max: 1e9, when: is("torus") },
      { key: "ea", label: "Semi-axis a", type: "number", min: 0, max: 1e9, when: is("ellipsoid") },
      { key: "eb", label: "Semi-axis b", type: "number", min: 0, max: 1e9, when: is("ellipsoid") },
      { key: "ec", label: "Semi-axis c", type: "number", min: 0, max: 1e9, when: is("ellipsoid") },
    ],
  },
  async run(_, o) {
    const pos = (k: keyof Opt, label: string) => {
      const x = num(o[k], label, 0, 1e9);
      if (x <= 0) throw new ToolError(`${label} must be more than 0.`);
      return x;
    };
    let vol: number;
    let area: number;
    const more: [string, string][] = [];
    const PI = Math.PI;
    switch (o.solid) {
      case "cube": {
        const s = pos("s", "Side");
        [vol, area] = [s ** 3, 6 * s * s];
        more.push(["Space diagonal", f(s * Math.sqrt(3))]);
        break;
      }
      case "cuboid": {
        const [l, w, h] = [pos("l", "Length"), pos("w", "Width"), pos("h", "Height")];
        [vol, area] = [l * w * h, 2 * (l * w + l * h + w * h)];
        more.push(["Space diagonal", f(Math.hypot(l, w, h))]);
        break;
      }
      case "sphere": {
        const r = pos("r", "Radius");
        [vol, area] = [(4 / 3) * PI * r ** 3, 4 * PI * r * r];
        break;
      }
      case "hemi": {
        const r = pos("r", "Radius");
        [vol, area] = [(2 / 3) * PI * r ** 3, 3 * PI * r * r];
        more.push(["Curved surface only", f(2 * PI * r * r)]);
        break;
      }
      case "cyl": {
        const [r, h] = [pos("r", "Radius"), pos("h", "Height")];
        [vol, area] = [PI * r * r * h, 2 * PI * r * (r + h)];
        more.push(["Curved surface only", f(2 * PI * r * h)]);
        break;
      }
      case "cone": {
        const [r, h] = [pos("r", "Radius"), pos("h", "Height")];
        const sl = Math.hypot(r, h);
        [vol, area] = [(PI * r * r * h) / 3, PI * r * (r + sl)];
        more.push(["Slant height", f(sl)], ["Curved surface only", f(PI * r * sl)]);
        break;
      }
      case "pyramid": {
        const [s, h] = [pos("s", "Side"), pos("h", "Height")];
        const sl = Math.hypot(h, s / 2);
        [vol, area] = [(s * s * h) / 3, s * s + 2 * s * sl];
        more.push(["Slant height of a face", f(sl)]);
        break;
      }
      case "torus": {
        const [R, r] = [pos("big", "Distance to tube centre"), pos("r", "Radius")];
        if (r >= R) throw new ToolError("The tube radius must be smaller than the distance to its centre.");
        [vol, area] = [2 * PI * PI * R * r * r, 4 * PI * PI * R * r];
        break;
      }
      case "ellipsoid": {
        const [a, b, c] = [pos("ea", "Semi-axis a"), pos("eb", "Semi-axis b"), pos("ec", "Semi-axis c")];
        const p = 1.6075;
        vol = (4 / 3) * PI * a * b * c;
        area = 4 * PI * (((a * b) ** p + (a * c) ** p + (b * c) ** p) / 3) ** (1 / p);
        more.push(["About the surface area", "within about 1% (no exact formula exists)"]);
        break;
      }
      default:
        throw new ToolError("Pick a solid.");
    }
    if (!Number.isFinite(vol) || !Number.isFinite(area)) throw new ToolError("Those sizes are too large.");
    return { primary: { label: "volume", value: f(vol) }, rows: [["Surface area", f(area)], ...more] };
  },
  examples: [
    {
      name: "box",
      input: null,
      expect: (o) =>
        o.primary.value === "24" && row(o, "Surface area") === "52" && row(o, "Space diagonal") === "5.3851648",
    },
    {
      name: "sphere",
      input: null,
      opts: { solid: "sphere" },
      expect: (o) => o.primary.value === "113.09734" && row(o, "Surface area") === "113.09734",
    },
    {
      name: "cone",
      input: null,
      opts: { solid: "cone", h: 4 },
      expect: (o) =>
        o.primary.value === "37.699112" && row(o, "Surface area") === "75.398224" && row(o, "Slant height") === "5",
    },
    {
      name: "square pyramid",
      input: null,
      opts: { solid: "pyramid", s: 4, h: 3 },
      expect: (o) => o.primary.value === "16" && row(o, "Surface area") === "44.84441",
    },
    {
      name: "edge: torus",
      input: null,
      opts: { solid: "torus", r: 2 },
      expect: (o) => o.primary.value === "394.78418",
    },
    { name: "invalid: fat torus", input: null, opts: { solid: "torus", r: 6 }, error: "smaller" },
  ],
});
export default def;
