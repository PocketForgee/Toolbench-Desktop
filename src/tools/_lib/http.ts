// One request model shared by the cURL converter and the request code generators.
import { ToolError } from "../../core/types";
import { base64Encode, utf8 } from "./codec";
import { shellWords, shQuote } from "./shell";

export interface Req {
  method: string;
  url: string;
  headers: [string, string][];
  /** Raw body, or form fields for multipart. */
  body?: string;
  form?: [string, string][];
  user?: string;
  insecure?: boolean;
}

const takesValue = new Set(
  "X request H header d data data-raw data-binary data-ascii data-urlencode F form u user A user-agent e referer b cookie url json o output T upload-file connect-timeout m max-time x proxy w write-out".split(
    " ",
  ),
);

/** Reads a curl command (bash or cmd style, with line breaks). Unknown flags are ignored, as in a dry run. */
export function parseCurl(cmd: string): Req {
  const w = shellWords(cmd.trim());
  if (w[0]?.toLowerCase().replace(/\.exe$/, "") !== "curl")
    throw new ToolError("Paste a command that starts with curl.");
  const r: Req = { method: "", url: "", headers: [] };
  const data: string[] = [];
  let get = false,
    head = false,
    json = false;
  const set = (name: string, v: string) => {
    switch (name) {
      case "X":
      case "request":
        r.method = v.toUpperCase();
        break;
      case "H":
      case "header": {
        const c = v.indexOf(":");
        if (c > 0) r.headers.push([v.slice(0, c).trim(), v.slice(c + 1).trim()]);
        break;
      }
      case "d":
      case "data":
      case "data-ascii":
        data.push(v.startsWith("@") ? v : v.replace(/[\r\n]/g, ""));
        break;
      case "data-raw":
      case "data-binary":
        data.push(v);
        break;
      case "json":
        json = true;
        data.push(v);
        break;
      case "data-urlencode": {
        const eq = v.indexOf("=");
        data.push(eq < 0 ? encodeURIComponent(v) : `${v.slice(0, eq + 1)}${encodeURIComponent(v.slice(eq + 1))}`);
        break;
      }
      case "F":
      case "form": {
        const eq = v.indexOf("=");
        (r.form ??= []).push(eq < 0 ? [v, ""] : [v.slice(0, eq), v.slice(eq + 1)]);
        break;
      }
      case "u":
      case "user":
        r.user = v;
        break;
      case "A":
      case "user-agent":
        r.headers.push(["User-Agent", v]);
        break;
      case "e":
      case "referer":
        r.headers.push(["Referer", v]);
        break;
      case "b":
      case "cookie":
        r.headers.push(["Cookie", v]);
        break;
      case "url":
        r.url = v;
        break;
    }
  };
  for (let i = 1; i < w.length; i++) {
    const a = w[i]!;
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      const name = eq > 0 ? a.slice(2, eq) : a.slice(2);
      if (name === "get") get = true;
      else if (name === "head") head = true;
      else if (name === "insecure") r.insecure = true;
      else if (takesValue.has(name)) {
        const v = eq > 0 ? a.slice(eq + 1) : w[++i];
        if (v === undefined) throw new ToolError(`--${name} needs a value.`);
        set(name, v);
      }
    } else if (a.startsWith("-") && a.length > 1) {
      // Short flags can be joined: -sSL, -XPOST, -H'…'.
      for (let j = 1; j < a.length; j++) {
        const f = a[j]!;
        if (f === "G") get = true;
        else if (f === "I") head = true;
        else if (f === "k") r.insecure = true;
        else if (takesValue.has(f)) {
          const rest = a.slice(j + 1);
          const v = rest || w[++i];
          if (v === undefined) throw new ToolError(`-${f} needs a value.`);
          set(f, v);
          break;
        }
      }
    } else if (!r.url) r.url = a;
  }
  if (!r.url) throw new ToolError("There's no URL in this command.");
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(r.url)) r.url = "http://" + r.url;
  if (json) {
    if (!hasHeader(r, "content-type")) r.headers.push(["Content-Type", "application/json"]);
    if (!hasHeader(r, "accept")) r.headers.push(["Accept", "application/json"]);
  }
  if (data.length) {
    if (get) {
      r.url += (r.url.includes("?") ? "&" : "?") + data.join("&");
    } else {
      r.body = data.join("&");
      if (!hasHeader(r, "content-type") && !r.form)
        r.headers.push(["Content-Type", "application/x-www-form-urlencoded"]);
    }
  }
  r.method ||= head ? "HEAD" : (r.body !== undefined || r.form) && !get ? "POST" : "GET";
  return r;
}

export const hasHeader = (r: Req, name: string) => r.headers.some(([k]) => k.toLowerCase() === name);
const header = (r: Req, name: string) => r.headers.find(([k]) => k.toLowerCase() === name)?.[1];
const isJson = (r: Req) => /json/i.test(header(r, "content-type") ?? "");
const jsonBody = (r: Req): unknown => {
  if (r.body === undefined || !isJson(r)) return undefined;
  try {
    return JSON.parse(r.body);
  } catch {
    return undefined;
  }
};

const q = (s: string) => JSON.stringify(s);
const indent = (s: string, pad: string) => s.replace(/\n/g, "\n" + pad);
const objLit = (pairs: [string, string][], pad: string) =>
  pairs.length ? `{\n${pairs.map(([k, v]) => `${pad}  ${q(k)}: ${q(v)},`).join("\n")}\n${pad}}` : "{}";

export function toFetch(r: Req): string {
  const headers = r.headers.filter(([k]) => !(r.form && k.toLowerCase() === "content-type"));
  if (r.user) headers.push(["Authorization", `Basic ${base64Encode(utf8(r.user))}`]);
  const lines: string[] = [];
  if (r.form) {
    lines.push("const form = new FormData();");
    for (const [k, v] of r.form)
      lines.push(
        v.startsWith("@") ? `form.append(${q(k)}, fileInput.files[0]); // was ${v}` : `form.append(${q(k)}, ${q(v)});`,
      );
    lines.push("");
  }
  const opts: string[] = [];
  if (r.method !== "GET") opts.push(`  method: ${q(r.method)},`);
  if (headers.length) opts.push(`  headers: ${indent(objLit(headers, ""), "  ")},`);
  const parsed = jsonBody(r);
  if (r.form) opts.push("  body: form,");
  else if (parsed !== undefined) opts.push(`  body: JSON.stringify(${indent(JSON.stringify(parsed, null, 2), "  ")}),`);
  else if (r.body !== undefined) opts.push(`  body: ${q(r.body)},`);
  lines.push(`const res = await fetch(${q(r.url)}${opts.length ? `, {\n${opts.join("\n")}\n}` : ""});`);
  lines.push(
    r.method === "HEAD" ? "console.log(res.status, [...res.headers]);" : "console.log(res.status, await res.text());",
  );
  return lines.join("\n");
}

export function toAxios(r: Req): string {
  const headers = r.headers.filter(([k]) => !(r.form && k.toLowerCase() === "content-type"));
  const lines = ['import axios from "axios";', ""];
  if (r.form) {
    lines.push("const form = new FormData();");
    for (const [k, v] of r.form)
      lines.push(
        v.startsWith("@") ? `form.append(${q(k)}, fileInput.files[0]); // was ${v}` : `form.append(${q(k)}, ${q(v)});`,
      );
    lines.push("");
  }
  const opts = [`  method: ${q(r.method.toLowerCase())},`, `  url: ${q(r.url)},`];
  if (headers.length) opts.push(`  headers: ${indent(objLit(headers, ""), "  ")},`);
  const parsed = jsonBody(r);
  if (r.form) opts.push("  data: form,");
  else if (parsed !== undefined) opts.push(`  data: ${indent(JSON.stringify(parsed, null, 2), "  ")},`);
  else if (r.body !== undefined) opts.push(`  data: ${q(r.body)},`);
  if (r.user) {
    const c = r.user.indexOf(":");
    opts.push(
      `  auth: { username: ${q(c < 0 ? r.user : r.user.slice(0, c))}, password: ${q(c < 0 ? "" : r.user.slice(c + 1))} },`,
    );
  }
  lines.push(`const res = await axios({\n${opts.join("\n")}\n});`, "console.log(res.status, res.data);");
  return lines.join("\n");
}

/** A Python literal for a JSON value. */
function py(v: unknown, pad = ""): string {
  if (v === null) return "None";
  if (v === true) return "True";
  if (v === false) return "False";
  if (typeof v === "number" || typeof v === "string") return JSON.stringify(v);
  const inner = pad + "    ";
  if (Array.isArray(v)) return v.length ? `[\n${v.map((x) => inner + py(x, inner)).join(",\n")},\n${pad}]` : "[]";
  const e = Object.entries(v as object);
  return e.length
    ? `{\n${e.map(([k, x]) => `${inner}${JSON.stringify(k)}: ${py(x, inner)}`).join(",\n")},\n${pad}}`
    : "{}";
}

export function toPython(r: Req): string {
  const headers = r.headers.filter(([k]) => !(r.form && k.toLowerCase() === "content-type"));
  const parsed = jsonBody(r);
  const jsonCt = parsed !== undefined;
  const lines = ["import requests", ""];
  const args = [q(r.url)];
  const shown = headers.filter(([k]) => !(jsonCt && k.toLowerCase() === "content-type"));
  if (shown.length) {
    lines.push(`headers = ${py(Object.fromEntries(shown))}`);
    args.push("headers=headers");
  }
  if (jsonCt) {
    lines.push(`payload = ${py(parsed)}`);
    args.push("json=payload");
  } else if (r.body !== undefined) {
    lines.push(`data = ${q(r.body)}`);
    args.push("data=data");
  }
  if (r.form) {
    const files = r.form.filter(([, v]) => v.startsWith("@"));
    const fields = r.form.filter(([, v]) => !v.startsWith("@"));
    if (fields.length) {
      lines.push(`form = ${py(Object.fromEntries(fields))}`);
      args.push("data=form");
    }
    if (files.length) {
      lines.push(
        `files = {${files.map(([k, v]) => `${q(k)}: open(${q(v.slice(1).replace(/;.*$/, ""))}, "rb")`).join(", ")}}`,
      );
      args.push("files=files");
    }
  }
  if (r.user) {
    const c = r.user.indexOf(":");
    args.push(`auth=(${q(c < 0 ? r.user : r.user.slice(0, c))}, ${q(c < 0 ? "" : r.user.slice(c + 1))})`);
  }
  if (r.insecure) args.push("verify=False");
  const m = r.method.toLowerCase();
  const call = ["get", "post", "put", "patch", "delete", "head", "options"].includes(m)
    ? `requests.${m}(${args.join(", ")})`
    : `requests.request(${[q(r.method), ...args].join(", ")})`;
  if (lines.at(-1) !== "") lines.push("");
  lines.push(`res = ${call}`, "print(res.status_code, res.text)");
  return lines.join("\n");
}

export function toCurl(r: Req): string {
  const parts = ["curl"];
  if (r.method !== "GET" && !(r.method === "POST" && (r.body !== undefined || r.form))) parts.push("-X", r.method);
  parts.push(shQuote(r.url));
  for (const [k, v] of r.headers) parts.push("-H", shQuote(`${k}: ${v}`));
  if (r.user) parts.push("-u", shQuote(r.user));
  if (r.body !== undefined) parts.push("--data-raw", shQuote(r.body));
  for (const [k, v] of r.form ?? []) parts.push("-F", shQuote(`${k}=${v}`));
  if (r.insecure) parts.push("-k");
  return parts.join(" ").replace(/ (-[A-Za-z]|--data-raw) /g, " \\\n  $1 ");
}
