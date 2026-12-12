import { invoke } from "@tauri-apps/api/core";
import { fmtBytes } from "../../core/format";
import { ToolError, type ToolDef } from "../../core/types";
import { base64Decode, base64Encode, utf8 } from "../_lib/codec";
import { parseCurl, type Req } from "../_lib/http";
import { isAndroid } from "../_lib/online";

type Opt = { follow: boolean; timeout: number };
type Reply = { status: number; statusText: string; headers: [string, string][]; body: Uint8Array; ms: number };

const TOKEN = /^[!#$%&'*+.^_`|~0-9a-z-]+$/i;

/** "METHOD url", header lines, a blank line, then the body; or a pasted curl command. */
export function parseRequest(text: string): Req {
  const t = text.trim();
  if (/^curl\s/i.test(t)) {
    const r = parseCurl(t);
    if (r.form) throw new ToolError("Form uploads (-F) aren't supported here: send JSON or text.");
    return checkUrl(r);
  }
  const [head = "", ...rest] = t.split(/\r?\n\s*\r?\n/);
  const [first = "", ...lines] = head.split(/\r?\n/);
  const m = /^(?:([A-Za-z]+)\s+)?(\S+)(?:\s+HTTP\/[\d.]+)?$/.exec(first.trim());
  if (!m) throw new ToolError("Start with the address, like: GET https://example.com");
  const headers: [string, string][] = lines
    .filter((l) => l.trim())
    .map((l) => {
      const i = l.indexOf(":");
      const k = l.slice(0, i).trim();
      if (i < 1 || !TOKEN.test(k)) throw new ToolError(`Headers are "Name: value" lines: "${l.trim().slice(0, 40)}"`);
      return [k, l.slice(i + 1).trim()];
    });
  const body = rest.join("\n\n");
  return checkUrl({
    method: (m[1] ?? (body ? "POST" : "GET")).toUpperCase(),
    url: m[2]!,
    headers,
    body: body || undefined,
  });
}

function checkUrl(r: Req): Req {
  let u: URL;
  try {
    u = new URL(/^[a-z]+:\/\//i.test(r.url) ? r.url : `https://${r.url}`);
  } catch {
    throw new ToolError(`Not a web address: ${r.url.slice(0, 60)}`);
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new ToolError("Only http and https addresses work.");
  if (!TOKEN.test(r.method)) throw new ToolError(`Not a method: ${r.method}`);
  if (r.body && (r.method === "GET" || r.method === "HEAD"))
    throw new ToolError(`${r.method} requests can't have a body. Use POST or PUT.`);
  return { ...r, url: u.href };
}

async function send(r: Req, o: Opt, signal: AbortSignal): Promise<Reply> {
  const timeoutMs = Math.min(120, Math.max(1, Math.round(o.timeout) || 30)) * 1000;
  if (isAndroid()) {
    // Native request: no CORS, so any API works.
    const x = await invoke<{
      status: number;
      statusText: string;
      headers: Record<string, string>;
      body: string;
      ms: number;
    }>("plugin:toolkit|http", {
      method: r.method,
      url: r.url,
      headers: Object.fromEntries(r.headers),
      body: r.body ? base64Encode(utf8(r.body)) : null,
      timeoutMs,
      followRedirects: o.follow !== false,
    }).catch((e: unknown) => {
      throw new ToolError(String(e).replace(/^Error:\s*/, ""));
    });
    return { ...x, headers: Object.entries(x.headers), body: base64Decode(x.body) };
  }
  const started = performance.now();
  const stop = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
  let res: Response;
  try {
    res = await fetch(r.url, {
      method: r.method,
      headers: r.headers,
      body: r.body,
      redirect: o.follow === false ? "manual" : "follow",
      signal: stop,
    });
  } catch (e) {
    if (signal.aborted) throw e;
    if ((e as Error)?.name === "TimeoutError") throw new ToolError("The server took too long to answer.");
    throw new ToolError(
      "The request failed. Check the address and your connection; on a computer, the server must also allow browser requests (CORS).",
    );
  }
  const body = new Uint8Array(await res.arrayBuffer());
  return {
    status: res.status,
    statusText: res.statusText,
    headers: [...res.headers],
    body,
    ms: Math.round(performance.now() - started),
  };
}

export function show(x: Reply): string {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(x.body);
    try {
      if (/^\s*[[{]/.test(text)) text = JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      /* not JSON: show as sent */
    }
  } catch {
    text = `(binary data, ${fmtBytes(x.body.length)})`;
  }
  const head = x.headers.map(([k, v]) => `${k.toLowerCase()}: ${v}`).join("\n");
  return `${x.status} ${x.statusText}`.trim() + ` · ${x.ms} ms · ${fmtBytes(x.body.length)}\n${head}\n\n${text}`;
}

const def: ToolDef<string, string, Opt> = {
  id: "http-client",
  name: "HTTP Client",
  category: "Developer",
  template: "text",
  online: true,
  action: "Send",
  keywords: [
    "http client",
    "api tester",
    "rest client",
    "postman alternative",
    "send http request",
    "test api",
    "curl online",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    'Sends an HTTP request and shows the status, time, headers and body (JSON pretty-printed). Write it as "POST https://…", header lines, a blank line and the body, or paste a curl command. Needs internet; it connects only to the address you type, when you tap Send.',
  options: {
    defaults: { follow: true, timeout: 30 },
    fields: [
      { key: "follow", label: "Follow redirects", type: "toggle" },
      { key: "timeout", label: "Give up after", type: "number", min: 1, max: 120, unit: "s" },
    ],
  },
  async run(input, o, ctx) {
    if (!input.trim()) return "";
    return show(await send(parseRequest(input), o, ctx.signal));
  },
  examples: [
    {
      name: "a JSON reply comes back pretty-printed",
      input: "GET https://api.example.com/items\nAccept: application/json",
      fetch: { "api.example.com/items": { id: 1, ok: true } },
      expect: (o: unknown) =>
        /^200 · \d+ ms · 18 B\n/.test(String(o)) && String(o).endsWith('{\n  "id": 1,\n  "ok": true\n}'),
    },
    {
      name: "edge: a curl command and a bare address both work",
      input: "curl -X POST https://api.example.com/items -H 'Content-Type: application/json' -d '{\"a\":1}'",
      fetch: { "api.example.com/items": "created" },
      expect: (o: unknown) => String(o).endsWith("\n\ncreated"),
    },
    { name: "invalid: a GET with a body", input: "GET https://example.com\n\nhello", error: "can't have a body" },
    { name: "invalid: not http", input: "ftp://example.com/file", error: "Only http" },
  ],
};
export default def;
