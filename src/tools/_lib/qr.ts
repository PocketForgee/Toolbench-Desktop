// QR codes: uqr (MIT) does the encoding; this draws the SVG and builds the payloads phones understand.
import { ToolError } from "../../core/types";

export const ECC_CHOICES: [string, string][] = [
  ["L", "Low, 7%"],
  ["M", "Medium, 15%"],
  ["Q", "Quartile, 25%"],
  ["H", "High, 30%"],
];
const attr = (s: string) =>
  String(s).replace(/[&"<>]/g, (c) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[c]!);

/** The module grid, true = dark; a ToolError when the text won't fit. */
export async function qrMatrix(text: string, ecc = "M"): Promise<boolean[][]> {
  if (!text) throw new ToolError("Type what the code should hold.");
  if (!["L", "M", "Q", "H"].includes(ecc)) throw new ToolError("Pick an error correction level.");
  const { encode } = await import("uqr");
  try {
    return encode(text, { ecc: ecc as "M", border: 0 }).data;
  } catch {
    throw new ToolError("Too much for one QR code: about 2,900 letters at Low error correction, 1,200 at High.");
  }
}

/** One path of horizontal runs; `px` per module, a 4-module quiet zone, optional caption lines below. */
export function matrixSvg(m: boolean[][], px = 10, fg = "#000000", bg = "#ffffff", caption: string[] = []) {
  const n = m.length;
  const q = 4;
  let d = "";
  m.forEach((row, y) => {
    for (let x = 0; x < n;) {
      if (!row[x]) {
        x++;
        continue;
      }
      let e = x;
      while (row[e]) e++;
      d += `M${x + q} ${y + q}h${e - x}v1h${x - e}z`;
      x = e;
    }
  });
  const side = (n + 2 * q) * px;
  const fs = Math.max(14, Math.round(side / 22));
  const extra = caption.length ? caption.length * fs * 1.4 + fs * 0.6 : 0;
  const text = caption
    .map(
      (c, i) =>
        `<text x="${side / 2}" y="${side + fs * (1.1 + i * 1.4)}" text-anchor="middle"${i === 0 ? ' font-weight="600"' : ""}>${attr(c)}</text>`,
    )
    .join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side + extra}" viewBox="0 0 ${side} ${side + extra}">` +
    `<rect width="100%" height="100%" fill="${attr(bg)}"/>` +
    `<path transform="scale(${px})" fill="${attr(fg)}" shape-rendering="crispEdges" d="${d}"/>` +
    (text ? `<g font-family="Nunito, 'Segoe UI', sans-serif" font-size="${fs}" fill="${attr(fg)}">${text}</g>` : "") +
    `</svg>`
  );
}

/** Wi-Fi join string (the format Android and iOS cameras read): \ ; , : " are escaped with a backslash. */
export function wifiPayload(ssid: string, password: string, auth: string, hidden: boolean) {
  const e = (s: string) => s.replace(/([\\;,:"])/g, "\\$1");
  if (!ssid) throw new ToolError("Type the network name.");
  if (new TextEncoder().encode(ssid).length > 32) throw new ToolError("A network name is at most 32 bytes.");
  if (auth === "nopass") return `WIFI:T:nopass;S:${e(ssid)};${hidden ? "H:true;" : ""};`;
  if (auth === "WPA" && (password.length < 8 || password.length > 63))
    throw new ToolError("A WPA password is 8 to 63 characters.");
  if (auth === "WEP" && !/^(.{5}|.{13}|[0-9a-f]{10}|[0-9a-f]{26})$/i.test(password))
    throw new ToolError("A WEP key is 5 or 13 characters, or 10 or 26 hex digits.");
  return `WIFI:T:${auth};S:${e(ssid)};P:${e(password)};${hidden ? "H:true;" : ""};`;
}

export type Contact = {
  first: string;
  last: string;
  org: string;
  title: string;
  phone: string;
  work: string;
  email: string;
  url: string;
  street: string;
  city: string;
  region: string;
  zip: string;
  country: string;
  note: string;
};

/** vCard 3.0 (RFC 2426), CRLF lines; text values escape \ , ; and newlines. */
export function vcard(c: Contact) {
  const e = (s: string) =>
    s
      .trim()
      .replace(/\\/g, "\\\\")
      .replace(/([,;])/g, "\\$1")
      .replace(/\r?\n/g, "\\n");
  const fn =
    [c.first, c.last]
      .map((s) => s.trim())
      .filter(Boolean)
      .join(" ") || c.org.trim();
  if (!fn) throw new ToolError("Add a name or an organisation.");
  const lines = ["BEGIN:VCARD", "VERSION:3.0", `N:${e(c.last)};${e(c.first)};;;`, `FN:${e(fn)}`];
  if (c.org.trim()) lines.push(`ORG:${e(c.org)}`);
  if (c.title.trim()) lines.push(`TITLE:${e(c.title)}`);
  if (c.phone.trim()) lines.push(`TEL;TYPE=CELL:${c.phone.trim()}`);
  if (c.work.trim()) lines.push(`TEL;TYPE=WORK:${c.work.trim()}`);
  if (c.email.trim()) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email.trim()))
      throw new ToolError("That email address doesn't look right.");
    lines.push(`EMAIL:${c.email.trim()}`);
  }
  if (c.url.trim()) lines.push(`URL:${c.url.trim()}`);
  if ([c.street, c.city, c.region, c.zip, c.country].some((s) => s.trim()))
    lines.push(`ADR;TYPE=WORK:;;${[c.street, c.city, c.region, c.zip, c.country].map(e).join(";")}`);
  if (c.note.trim()) lines.push(`NOTE:${e(c.note)}`);
  lines.push("END:VCARD");
  return lines.join("\r\n");
}

/** Split "A:1;B:x\;y;;" on unescaped semicolons into [key, value] pairs. */
function fields(s: string): [string, string][] {
  const out: [string, string][] = [];
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\" && i + 1 < s.length) cur += s[++i];
    else if (s[i] === ";") {
      if (cur) {
        const k = cur.indexOf(":");
        out.push(k > 0 ? [cur.slice(0, k).toUpperCase(), cur.slice(k + 1)] : [cur, ""]);
      }
      cur = "";
    } else cur += s[i];
  }
  if (cur) {
    const k = cur.indexOf(":");
    out.push(k > 0 ? [cur.slice(0, k).toUpperCase(), cur.slice(k + 1)] : [cur, ""]);
  }
  return out;
}
const unesc = (s: string) => s.replace(/\\n/gi, "\n").replace(/\\([\\,;:])/g, "$1");

/** What a scanned code holds, as a kind and labelled rows. */
export function readPayload(raw: string): { kind: string; rows: [string, string][]; link?: string } {
  const t = raw.trim();
  if (/^WIFI:/i.test(t)) {
    const f = new Map(fields(t.slice(5)));
    const auth = f.get("T") || "nopass";
    return {
      kind: "Wi-Fi network",
      rows: [
        ["Network", f.get("S") ?? ""],
        ["Password", f.get("P") ?? "(none)"],
        ["Security", auth === "nopass" ? "Open" : auth],
        ...(f.get("H") === "true" ? ([["Hidden", "Yes"]] as [string, string][]) : []),
      ],
    };
  }
  if (/^BEGIN:VCARD/i.test(t)) {
    const rows: [string, string][] = [];
    const LABEL: Record<string, string> = {
      FN: "Name",
      ORG: "Organisation",
      TITLE: "Title",
      TEL: "Phone",
      EMAIL: "Email",
      URL: "Website",
      ADR: "Address",
      NOTE: "Note",
    };
    for (const line of t.replace(/\r?\n[ \t]/g, "").split(/\r?\n/)) {
      const i = line.indexOf(":");
      if (i < 1) continue;
      const key = line.slice(0, i).split(";")[0]!.toUpperCase();
      if (!Object.hasOwn(LABEL, key)) continue;
      let v = line.slice(i + 1);
      if (key === "ADR")
        v = v
          .split(/(?<!\\);/)
          .filter(Boolean)
          .join(", ");
      else if (key === "ORG")
        v = v
          .split(/(?<!\\);/)
          .filter(Boolean)
          .join(", ");
      rows.push([LABEL[key]!, unesc(v)]);
    }
    return { kind: "Contact card", rows };
  }
  if (/^MECARD:/i.test(t)) {
    const LABEL: Record<string, string> = {
      N: "Name",
      TEL: "Phone",
      EMAIL: "Email",
      URL: "Website",
      ADR: "Address",
      NOTE: "Note",
      ORG: "Organisation",
    };
    return {
      kind: "Contact card",
      rows: fields(t.slice(7))
        .filter(([k]) => Object.hasOwn(LABEL, k))
        .map(([k, v]) => [LABEL[k]!, k === "N" ? v.split(",").reverse().join(" ").trim() : v]),
    };
  }
  if (/^mailto:/i.test(t)) {
    const [to, q] = t.slice(7).split("?");
    const p = new URLSearchParams(q ?? "");
    return {
      kind: "Email",
      rows: [
        ["To", decodeURIComponent(to ?? "")],
        ...(p.get("subject") ? ([["Subject", p.get("subject")!]] as [string, string][]) : []),
        ...(p.get("body") ? ([["Message", p.get("body")!]] as [string, string][]) : []),
      ],
      link: t,
    };
  }
  if (/^tel:/i.test(t)) return { kind: "Phone number", rows: [["Number", t.slice(4)]], link: t };
  if (/^(smsto|sms):/i.test(t)) {
    const [num, ...msg] = t.replace(/^(smsto|sms):/i, "").split(":");
    return {
      kind: "Text message",
      rows: [["To", num ?? ""], ...(msg.length ? ([["Message", msg.join(":")]] as [string, string][]) : [])],
    };
  }
  if (/^geo:/i.test(t)) {
    const [lat, lon] = t.slice(4).split(/[,?]/);
    return {
      kind: "Location",
      rows: [
        ["Latitude", lat ?? ""],
        ["Longitude", lon ?? ""],
      ],
    };
  }
  if (/^otpauth:\/\//i.test(t)) {
    try {
      const u = new URL(t);
      const label = decodeURIComponent(u.pathname.replace(/^\/+/, ""));
      return {
        kind: "Two-factor sign-in setup",
        rows: [
          ["Account", label],
          ["Issuer", u.searchParams.get("issuer") ?? ""],
          ["Type", u.hostname.toUpperCase()],
        ],
      };
    } catch {
      /* falls through to text */
    }
  }
  if (/^BEGIN:VCALENDAR|^BEGIN:VEVENT/i.test(t)) {
    const get = (k: string) => new RegExp(`^${k}[^:\\n]*:(.*)$`, "im").exec(t)?.[1]?.trim() ?? "";
    return {
      kind: "Calendar event",
      rows: [
        ["Event", unesc(get("SUMMARY"))],
        ["Starts", get("DTSTART")],
        ["Ends", get("DTEND")],
        ["Where", unesc(get("LOCATION"))],
      ].filter(([, v]) => v) as [string, string][],
    };
  }
  if (/^https?:\/\/\S+$/i.test(t)) {
    try {
      const u = new URL(t);
      return {
        kind: "Web link",
        rows: [
          ["Site", u.hostname],
          ["Address", t],
        ],
        link: t,
      };
    } catch {
      /* falls through to text */
    }
  }
  return { kind: "Text", rows: [["Text", t]] };
}

/** Grey-level pixels for a matrix, `px` a module with a quiet zone: for tests and previews. */
export function rasterize(m: boolean[][], px = 4) {
  const side = (m.length + 8) * px;
  const data = new Uint8ClampedArray(side * side * 4).fill(255);
  m.forEach((row, y) =>
    row.forEach((on, x) => {
      if (!on) return;
      for (let dy = 0; dy < px; dy++)
        for (let dx = 0; dx < px; dx++) {
          const i = (((y + 4) * px + dy) * side + (x + 4) * px + dx) * 4;
          data[i] = data[i + 1] = data[i + 2] = 0;
        }
    }),
  );
  return { data, width: side, height: side };
}
