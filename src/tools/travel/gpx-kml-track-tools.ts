import { ToolError, type Stat, type ToolDef } from "../../core/types";

type Show = "summary" | "gpx" | "kml" | "geojson" | "csv";
type Opt = { show: Show };

/** A point of a track; `t` in milliseconds since 1970. */
export interface Pt {
  lat: number;
  lon: number;
  ele?: number;
  t?: number;
}

const num = (s: string | undefined) => (s === undefined || s.trim() === "" ? undefined : Number(s));
const time = (s: string | undefined) => {
  const t = s ? Date.parse(s.trim()) : NaN;
  return Number.isFinite(t) ? t : undefined;
};
const inner = (xml: string, tag: string) =>
  new RegExp(`<${tag}\\b[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`, "i").exec(xml)?.[1]?.trim();
const ok = (p: Pt) =>
  Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;

/** The points of a GPX, KML or GeoJSON track, and its name. */
export function readTrack(text: string): { name: string; pts: Pt[] } {
  const s = text.trim();
  let pts: Pt[] = [];
  let name = "";
  if (s.startsWith("{")) {
    let j: unknown;
    try {
      j = JSON.parse(s);
    } catch {
      throw new ToolError("This JSON can't be read: it isn't whole.");
    }
    const walk = (g: unknown, times?: unknown) => {
      if (!g || typeof g !== "object") return;
      const o = g as Record<string, unknown>;
      if (o.type === "FeatureCollection" && Array.isArray(o.features)) o.features.forEach((f) => walk(f));
      else if (o.type === "Feature") {
        const props = (o.properties ?? {}) as Record<string, unknown>;
        if (!name && typeof props.name === "string") name = props.name;
        walk(o.geometry, props.coordTimes ?? props.times);
      } else if (Array.isArray(o.coordinates)) {
        const line = (c: unknown[], ts?: unknown) =>
          c.forEach((x, i) => {
            if (!Array.isArray(x)) return;
            pts.push({
              lon: Number(x[0]),
              lat: Number(x[1]),
              ele: x[2] === undefined ? undefined : Number(x[2]),
              t: Array.isArray(ts) ? time(String(ts[i])) : undefined,
            });
          });
        if (o.type === "LineString" || o.type === "MultiPoint") line(o.coordinates, times);
        else if (o.type === "MultiLineString")
          o.coordinates.forEach((c, k) => Array.isArray(c) && line(c, Array.isArray(times) ? times[k] : undefined));
        else if (o.type === "Point") line([o.coordinates]);
      }
    };
    walk(j);
  } else if (/<gpx\b/i.test(s)) {
    name = inner(s, "name") ?? "";
    const re = (tag: string) => new RegExp(`<${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${tag}>)`, "gi");
    for (const tag of ["trkpt", "rtept", "wpt"]) {
      for (const m of s.matchAll(re(tag))) {
        const at = (k: string) => new RegExp(`\\b${k}\\s*=\\s*["']([^"']*)["']`, "i").exec(m[1]!)?.[1];
        const body = m[2] ?? "";
        pts.push({
          lat: Number(at("lat")),
          lon: Number(at("lon")),
          ele: num(inner(body, "ele")),
          t: time(inner(body, "time")),
        });
      }
      if (pts.length) break;
    }
  } else if (/<kml\b/i.test(s)) {
    name = inner(s, "name") ?? "";
    // Timed tracks (gx:Track) first, then lines and points.
    const whens = [...s.matchAll(/<when>([^<]*)<\/when>/gi)].map((m) => time(m[1]));
    const coords = [...s.matchAll(/<gx:coord>([^<]*)<\/gx:coord>/gi)].map((m) => m[1]!.trim().split(/\s+/));
    if (coords.length)
      coords.forEach((c, i) => pts.push({ lon: Number(c[0]), lat: Number(c[1]), ele: num(c[2]), t: whens[i] }));
    else
      for (const m of s.matchAll(/<coordinates>([\s\S]*?)<\/coordinates>/gi))
        for (const tuple of m[1]!.trim().split(/\s+/)) {
          const [lon, lat, ele] = tuple.split(",");
          pts.push({ lon: Number(lon), lat: Number(lat), ele: num(ele) });
        }
  } else throw new ToolError("This isn't a GPX, KML or GeoJSON track. Open a .gpx, .kml or .geojson file.");
  pts = pts.filter(ok);
  if (!pts.length) throw new ToolError("No track points in this file.");
  return { name, pts };
}

/** Metres between two points (haversine, mean Earth radius). */
export function metres(a: Pt, b: Pt) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const hms = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
const km = (m: number) => `${(m / 1000).toFixed(2)} km (${(m / 1609.344).toFixed(2)} mi)`;
const kmh = (mps: number) => `${(mps * 3.6).toFixed(1)} km/h (${(mps * 2.236_936).toFixed(1)} mph)`;

export function summary(pts: Pt[]): Stat[] {
  let dist = 0;
  let moving = 0;
  let movingDist = 0;
  let top = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = metres(pts[i - 1]!, pts[i]!);
    dist += d;
    const a = pts[i - 1]!.t;
    const b = pts[i]!.t;
    if (a !== undefined && b !== undefined && b > a) {
      const dt = (b - a) / 1000;
      // Standing still (under 0.5 m/s) and long gaps (the tracker paused) aren't moving time.
      if (d / dt >= 0.5 && dt < 600) {
        moving += dt * 1000;
        movingDist += d;
      }
      if (dt >= 2) top = Math.max(top, d / dt);
    }
  }
  const out: Stat[] = [
    { label: "Distance", value: km(dist) },
    { label: "Points", value: String(pts.length) },
  ];
  const first = pts.find((p) => p.t !== undefined)?.t;
  const last = [...pts].reverse().find((p) => p.t !== undefined)?.t;
  if (first !== undefined && last !== undefined && last > first) {
    out.push({ label: "Time", value: hms(last - first) });
    if (moving > 0) {
      out.push({ label: "Moving time", value: hms(moving) });
      const v = movingDist / (moving / 1000);
      out.push({ label: "Average speed", value: kmh(v) });
      const pace = 1000 / v;
      out.push({
        label: "Pace",
        value: `${Math.floor(pace / 60)}:${String(Math.round(pace % 60)).padStart(2, "0")} /km`,
      });
      out.push({ label: "Top speed", value: kmh(top) });
    }
    out.push({ label: "Started", value: new Date(first).toISOString().replace("T", " ").slice(0, 16) + " UTC" });
  }
  const eles = pts.map((p) => p.ele).filter((e): e is number => e !== undefined && Number.isFinite(e));
  if (eles.length > 1) {
    // Changes under 3 m are GPS noise, not climbing.
    let up = 0;
    let down = 0;
    let ref = eles[0]!;
    for (const e of eles) {
      if (e - ref > 3) {
        up += e - ref;
        ref = e;
      } else if (ref - e > 3) {
        down += ref - e;
        ref = e;
      }
    }
    out.push(
      { label: "Climb", value: `${Math.round(up)} m` },
      { label: "Descent", value: `${Math.round(down)} m` },
      { label: "Highest", value: `${Math.round(Math.max(...eles))} m` },
      { label: "Lowest", value: `${Math.round(Math.min(...eles))} m` },
    );
  }
  return out;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const iso = (t: number) => new Date(t).toISOString().replace(/\.000Z$/, "Z");

export function write(show: Exclude<Show, "summary">, name: string, pts: Pt[]): string {
  const title = esc(name || "Track");
  switch (show) {
    case "gpx":
      return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Toolbench" xmlns="http://www.topografix.com/GPX/1/1">\n<trk><name>${title}</name><trkseg>\n${pts
        .map(
          (p) =>
            `<trkpt lat="${p.lat}" lon="${p.lon}">${p.ele !== undefined ? `<ele>${p.ele}</ele>` : ""}${p.t !== undefined ? `<time>${iso(p.t)}</time>` : ""}</trkpt>`,
        )
        .join("\n")}\n</trkseg></trk>\n</gpx>\n`;
    case "kml":
      return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n<Document><name>${title}</name>\n<Placemark><name>${title}</name><LineString><tessellate>1</tessellate><coordinates>\n${pts
        .map((p) => `${p.lon},${p.lat}${p.ele !== undefined ? `,${p.ele}` : ""}`)
        .join("\n")}\n</coordinates></LineString></Placemark>\n</Document>\n</kml>\n`;
    case "geojson": {
      const timed = pts.every((p) => p.t !== undefined);
      return `${JSON.stringify(
        {
          type: "Feature",
          properties: { name: name || "Track", ...(timed ? { coordTimes: pts.map((p) => iso(p.t!)) } : {}) },
          geometry: {
            type: "LineString",
            coordinates: pts.map((p) => (p.ele !== undefined ? [p.lon, p.lat, p.ele] : [p.lon, p.lat])),
          },
        },
        null,
        1,
      )}\n`;
    }
    case "csv":
      return `lat,lon,elevation,time\n${pts
        .map((p) => `${p.lat},${p.lon},${p.ele ?? ""},${p.t !== undefined ? iso(p.t) : ""}`)
        .join("\n")}\n`;
  }
}

const def: ToolDef<string, string | Stat[], Opt> = {
  id: "gpx-kml-track-tools",
  name: "GPX / KML Track Tools",
  category: "Travel",
  template: "text",
  keywords: ["gpx viewer", "gpx to kml", "kml to gpx", "geojson", "hiking track", "run distance elevation"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  opens: [
    "application/gpx+xml",
    "application/vnd.google-earth.kml+xml",
    "application/geo+json",
    "application/octet-stream",
  ],
  options: {
    defaults: { show: "summary" },
    fields: [
      {
        key: "show",
        label: "Show",
        type: "segmented",
        choices: [
          ["summary", "Summary"],
          ["gpx", "GPX"],
          ["kml", "KML"],
          ["geojson", "GeoJSON"],
          ["csv", "CSV"],
        ],
      },
    ],
  },
  about:
    "Open a run, ride or hike recorded as GPX, KML or GeoJSON to see its distance, time, moving time, pace, top speed and climb, or turn it into another of those formats (or CSV) for another app. Nothing is uploaded.",
  async run(text, o) {
    if (!text.trim()) return "";
    const { name, pts } = readTrack(text);
    return o.show === "summary" || !o.show ? summary(pts) : write(o.show, name, pts);
  },
  saveName: (out) =>
    typeof out !== "string"
      ? "track.txt"
      : out.includes("<gpx")
        ? "track.gpx"
        : out.includes("<kml")
          ? "track.kml"
          : out.startsWith("{")
            ? "track.geojson"
            : "track.csv",
  examples: [
    {
      name: "a timed GPX: distance, time and climb",
      input: `<gpx><trk><name>Walk</name><trkseg>
<trkpt lat="0" lon="0"><ele>10</ele><time>2026-05-01T07:00:00Z</time></trkpt>
<trkpt lon="0.01" lat="0"><ele>20</ele><time>2026-05-01T07:01:00Z</time></trkpt>
<trkpt lat="0" lon="0.02"><ele>15</ele><time>2026-05-01T07:02:00Z</time></trkpt>
</trkseg></trk></gpx>`,
      opts: { show: "summary" },
      expect: (out) => {
        const v = Object.fromEntries((out as Stat[]).map((s) => [s.label, s.value]));
        return (
          v.Distance === "2.22 km (1.38 mi)" &&
          v.Time === "0:02:00" &&
          v.Climb === "10 m" &&
          v.Descent === "5 m" &&
          v["Average speed"] === "66.7 km/h (41.5 mph)"
        );
      },
    },
    {
      name: "KML line to GPX",
      input: `<kml><Document><Placemark><name>Ride</name><LineString><coordinates>1,2,3 4,5,6</coordinates></LineString></Placemark></Document></kml>`,
      opts: { show: "gpx" },
      expect: (out) =>
        typeof out === "string" &&
        out.includes("<name>Ride</name>") &&
        out.includes('<trkpt lat="2" lon="1"><ele>3</ele></trkpt>\n<trkpt lat="5" lon="4"><ele>6</ele></trkpt>'),
    },
    { name: "invalid: not a track", input: "hello there", opts: { show: "summary" }, error: "isn't a GPX" },
  ],
};
export default def;
