import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { dms, fromUtm, parseLatLon, toUtm } from "../_lib/geo";

type Opt = { input: string };

const BANDS = "CDEFGHJKLMNPQRSTUVWX";
const ddm = (v: number, pos: string, neg: string) => {
  const a = Math.abs(v);
  const d = Math.floor(a);
  return `${d}° ${((a - d) * 60).toFixed(4)}′ ${v < 0 ? neg : pos}`;
};

// Reads decimal degrees, degrees-minutes-seconds or UTM ("31U 448252 5411955") and writes all forms. UTM by the
// Krüger series on WGS-84 (millimetre-exact inside a zone); tested: 45° N on a central meridian = 4,982,950.4 m N.
// Check: the Eiffel Tower, 48.8584, 2.2945 → 31U 448252 5411955.
const def = calc<Opt>({
  id: "coordinate-converter-dd-dms-utm",
  name: "Coordinate Converter (DD/DMS/UTM)",
  category: "Travel",
  keywords: [
    "coordinate converter",
    "dms to decimal",
    "decimal to dms",
    "utm converter",
    "lat long converter",
    "gps coordinates",
  ],
  about:
    "Convert a GPS position between decimal degrees, degrees and minutes, degrees-minutes-seconds and UTM, in any direction.",
  options: {
    defaults: { input: "48.8584, 2.2945" },
    fields: [
      {
        key: "input",
        label: "Position (any format)",
        type: "text",
        placeholder: "48.8584, 2.2945 · 48°51′30″N 2°17′40″E · 31U 448252 5411955",
      },
    ],
  },
  async run(_, o) {
    const t = String(o.input ?? "").trim();
    const u = /^(\d{1,2})\s*([C-HJ-NP-X])\s+(\d+(?:\.\d+)?)\s*m?\s*E?\s+(\d+(?:\.\d+)?)\s*m?\s*N?$/i.exec(t);
    let lat: number;
    let lon: number;
    if (u) {
      const zone = +u[1]!;
      if (zone < 1 || zone > 60) throw new ToolError("UTM zones run from 1 to 60.");
      const band = u[2]!.toUpperCase();
      const e = +u[3]!;
      const n = +u[4]!;
      if (e < 100000 || e > 900000 || n > 10000000)
        throw new ToolError("That UTM easting or northing is out of range.");
      [lat, lon] = fromUtm(zone, BANDS.indexOf(band) < 10, e, n);
    } else [lat, lon] = parseLatLon(t);
    let utm = "outside UTM (polar: use UPS)";
    if (lat >= -80 && lat <= 84) {
      const x = toUtm(lat, lon);
      utm = `${x.zone}${x.band} ${Math.round(x.e)} ${Math.round(x.n)}`;
    }
    return {
      primary: { label: "decimal degrees", value: `${lat.toFixed(6)}, ${lon.toFixed(6)}` },
      rows: [
        ["Degrees, minutes, seconds", `${dms(lat, "N", "S")}, ${dms(lon, "E", "W")}`],
        ["Degrees and minutes", `${ddm(lat, "N", "S")}, ${ddm(lon, "E", "W")}`],
        ["UTM (WGS-84)", utm],
      ],
    };
  },
  examples: [
    {
      name: "decimal to everything",
      input: null,
      expect: (o) =>
        row(o, "UTM (WGS-84)") === "31U 448252 5411955" &&
        row(o, "Degrees, minutes, seconds") === "48° 51′ 30.24″ N, 2° 17′ 40.20″ E",
    },
    {
      name: "UTM back to decimal",
      input: null,
      opts: { input: "31U 448252 5411955" },
      expect: (o) => o.primary.value.startsWith("48.8584") && o.primary.value.endsWith(", 2.294500"),
    },
    {
      name: "edge: southern hemisphere DMS",
      input: null,
      opts: { input: "33°52′7.7″S 151°12′33.5″E" },
      expect: (o) => o.primary.value === "-33.868806, 151.209306" && row(o, "UTM (WGS-84)")!.startsWith("56H "),
    },
    { name: "invalid: zone 61", input: null, opts: { input: "61U 448252 5411955" }, error: "zones run from 1 to 60" },
  ],
});
export default def;
