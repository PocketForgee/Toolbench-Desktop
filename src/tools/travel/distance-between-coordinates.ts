import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { dms, haversine, midpoint, parseLatLon, vincenty } from "../_lib/geo";

type Opt = { a: string; b: string };

const POINTS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];

// Distance on the WGS-84 ellipsoid by Vincenty's inverse formula (as GPS maps measure), with the spherical
// haversine figure for comparison, the initial bearing and the midpoint. Checks: Vincenty's own test line, Flinders
// Peak to Buninyong, is 54,972.271 m (tests/astro.test.ts); London to Paris 343.92 km, bearing 148.0° (SSE).
const def = calc<Opt>({
  id: "distance-between-coordinates",
  name: "Distance Between Coordinates",
  category: "Travel",
  keywords: [
    "distance between coordinates",
    "gps distance",
    "lat long distance",
    "haversine",
    "great circle distance",
    "bearing between points",
  ],
  about:
    "The straight-line distance between two GPS points, in km, miles and nautical miles, measured on the Earth's real shape, with the compass bearing and the midpoint.",
  options: {
    defaults: { a: "51.5074, -0.1278", b: "48.8566, 2.3522" },
    fields: [
      { key: "a", label: "From (lat, lon or 51°30′N 0°7′W)", type: "text" },
      { key: "b", label: "To", type: "text" },
    ],
  },
  async run(_, o) {
    const a = parseLatLon(o.a);
    const b = parseLatLon(o.b);
    const v = vincenty(a, b);
    const m = v?.m ?? haversine(a, b);
    if (!Number.isFinite(m)) throw new ToolError("Those points can't be measured.");
    const brg = v?.bearing ?? 0;
    const mid = midpoint(a, b);
    return {
      primary: {
        label: "km",
        value: (m / 1000).toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 }),
      },
      rows: [
        ["Miles", (m / 1609.344).toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 })],
        ["Nautical miles", (m / 1852).toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 })],
        ["On a sphere (haversine)", `${(haversine(a, b) / 1000).toFixed(2)} km`],
        ["Initial bearing", m ? `${brg.toFixed(1)}° (${POINTS[Math.round(brg / 22.5) % 16]})` : "—"],
        [
          "Midpoint",
          `${mid[0].toFixed(5)}, ${mid[1].toFixed(5)} (${dms(mid[0], "N", "S", 0)}, ${dms(mid[1], "E", "W", 0)})`,
        ],
        ...(v ? [] : [["Note", "nearly opposite points: shown on a sphere"] as [string, string]]),
      ],
    };
  },
  examples: [
    {
      name: "London to Paris",
      input: null,
      expect: (o) =>
        o.primary.value === "343.92" &&
        row(o, "Initial bearing") === "148.0° (SSE)" &&
        row(o, "On a sphere (haversine)") === "343.56 km",
    },
    {
      name: "DMS input",
      input: null,
      opts: { a: "51°30′26.6″N 0°7′40.1″W", b: "48°51′23.8″N 2°21′7.9″E" },
      expect: (o) => o.primary.value.startsWith("343.9"),
    },
    {
      name: "edge: same point",
      input: null,
      opts: { b: "51.5074, -0.1278" },
      expect: (o) => o.primary.value === "0.00" && row(o, "Initial bearing") === "—",
    },
    { name: "invalid: latitude 95", input: null, opts: { a: "95, 10" }, error: "Latitude" },
  ],
});
export default def;
