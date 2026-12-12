import { ToolError, type ToolDef } from "../../core/types";

/** Header lines unfolded (continuation lines joined), name lower-cased, in order. */
export function parseHeaders(raw: string): [name: string, value: string][] {
  const head = raw.replace(/\r\n?/g, "\n").split(/\n\s*\n/)[0]!;
  const out: [string, string][] = [];
  for (const line of head.split("\n")) {
    if (/^[ \t]/.test(line) && out.length) out[out.length - 1]![1] += " " + line.trim();
    else {
      const m = /^([!-9;-~]+):\s*(.*)$/.exec(line);
      if (m) out.push([m[1]!.toLowerCase(), m[2]!.trim()]);
    }
  }
  return out;
}

// The address in <...> when there is one, so a display name like "x@bank.example" can't stand in for it.
const domainOf = (addr: string) => /@([\w.-]+)/.exec(/<([^>]*)>/.exec(addr)?.[1] ?? addr)?.[1]?.toLowerCase() ?? "";
const base = (d: string) => d.split(".").slice(-2).join(".");

const def: ToolDef<string, string> = {
  id: "email-header-analyzer",
  name: "Email Header Analyzer",
  category: "Security",
  template: "text",
  keywords: [
    "email headers",
    "spf dkim dmarc",
    "phishing email check",
    "received headers",
    "trace email",
    "spoofed email",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Paste an email's full headers (Show original in Gmail, View source in Outlook) to see the path it took with the delay at each hop, the SPF, DKIM and DMARC results, and warning signs of spoofing.",
  async run(raw) {
    if (!raw.trim()) return "";
    const h = parseHeaders(raw);
    if (!h.length) throw new ToolError("There are no headers here. Paste the lines that look like Name: value.");
    const get = (n: string) => h.find(([k]) => k === n)?.[1] ?? "";
    const out: string[] = [];
    const from = get("from"),
      ret = get("return-path"),
      reply = get("reply-to");
    out.push(
      `From: ${from || "(none)"}`,
      `To: ${get("to") || "(none)"}`,
      `Subject: ${get("subject") || "(none)"}`,
      `Date: ${get("date") || "(none)"}`,
    );
    if (get("message-id")) out.push(`Message-ID: ${get("message-id")}`);
    // Received headers are added on top, so the first hop is the last one.
    const hops = h
      .filter(([k]) => k === "received")
      .map(([, v]) => {
        const by = /\bby\s+([^\s;()]+)/i.exec(v)?.[1] ?? "?";
        const fr = /\bfrom\s+([^\s;()]+)/i.exec(v)?.[1] ?? "";
        const ip = /\[(\d{1,3}(?:\.\d{1,3}){3}|[0-9a-f:]+:[0-9a-f:]*)\]/i.exec(v)?.[1] ?? "";
        const when = Date.parse(
          v
            .slice(v.lastIndexOf(";") + 1)
            .trim()
            .replace(/\s*\([^)]*\)\s*$/, ""),
        );
        return { by, fr, ip, when };
      })
      .reverse();
    if (hops.length) {
      out.push("", `Route (${hops.length} hop${hops.length === 1 ? "" : "s"}, first to last):`);
      hops.forEach((p, i) => {
        const prev = hops[i - 1];
        const delay = prev && !isNaN(p.when) && !isNaN(prev.when) ? Math.round((p.when - prev.when) / 1000) : NaN;
        out.push(
          `${i + 1}. ${p.fr ? `${p.fr} → ` : ""}${p.by}${p.ip ? ` [${p.ip}]` : ""}${isNaN(delay) ? "" : `  +${delay < 0 ? "?" : delay < 120 ? `${delay}s` : `${Math.round(delay / 60)} min`}`}`,
        );
      });
    }
    const auth = h
      .filter(([k]) => k === "authentication-results" || k === "arc-authentication-results")
      .map(([, v]) => v)
      .join(" ");
    const res = (m: string) =>
      new RegExp(`\\b${m}=(\\w+)`, "i").exec(auth)?.[1]?.toLowerCase() ??
      (m === "spf" ? /^(\w+)/.exec(get("received-spf"))?.[1]?.toLowerCase() : undefined);
    const spf = res("spf"),
      dkim = res("dkim"),
      dmarc = res("dmarc");
    out.push(
      "",
      "Checks:",
      `SPF: ${spf ?? "not reported"}`,
      `DKIM: ${dkim ?? (get("dkim-signature") ? "signed, result not reported" : "not signed")}`,
      `DMARC: ${dmarc ?? "not reported"}`,
    );
    const warn: string[] = [];
    for (const [n, v] of [
      ["SPF", spf],
      ["DKIM", dkim],
      ["DMARC", dmarc],
    ] as const)
      if (v && /fail|softfail|permerror|none/.test(v))
        warn.push(`${n} is ${v}: the sender's domain doesn't vouch for this message.`);
    const fd = domainOf(from);
    if (fd && ret && domainOf(ret) && base(domainOf(ret)) !== base(fd))
      warn.push(
        `Return-Path domain (${domainOf(ret)}) differs from From (${fd}). Common for mailing services, but also for spoofing.`,
      );
    if (fd && reply && domainOf(reply) && base(domainOf(reply)) !== base(fd))
      warn.push(`Replies go to ${domainOf(reply)}, not ${fd}. Be careful before answering.`);
    const dkimD = /\bd=([\w.-]+)/i.exec(get("dkim-signature"))?.[1]?.toLowerCase();
    if (fd && dkimD && base(dkimD) !== base(fd)) warn.push(`Signed by ${dkimD}, not by ${fd}.`);
    const name = /^"?([^"<]*)"?\s*</.exec(from)?.[1]?.trim() ?? "";
    const named = /@([\w-]+\.[\w.]+)/.exec(name)?.[1];
    if (named && fd && base(named.toLowerCase()) !== base(fd))
      warn.push(`The display name shows ${named}, but the real address is at ${fd}.`);
    out.push(
      "",
      warn.length ? `Warnings:\n${warn.map((w) => `- ${w}`).join("\n")}` : "No warning signs found in the headers.",
    );
    return out.join("\n");
  },
  examples: [
    {
      name: "a legitimate message",
      input: `Received: by mx.google.com with SMTP id x; Tue, 10 Dec 2026 10:00:05 +0000
Received: from mail.shop.example (mail.shop.example [203.0.113.5]) by mx.google.com; Tue, 10 Dec 2026 10:00:02 +0000
Authentication-Results: mx.google.com; spf=pass smtp.mailfrom=shop.example; dkim=pass header.d=shop.example; dmarc=pass
DKIM-Signature: v=1; a=rsa-sha256; d=shop.example; s=k1
From: Shop <orders@shop.example>
To: me@example.com
Subject: Your order
Date: Tue, 10 Dec 2026 10:00:00 +0000`,
      expect: (s) =>
        s.includes(
          "Route (2 hops, first to last):\n1. mail.shop.example → mx.google.com [203.0.113.5]\n2. mx.google.com  +3s",
        ) &&
        s.includes("SPF: pass\nDKIM: pass\nDMARC: pass") &&
        s.endsWith("No warning signs found in the headers."),
    },
    {
      name: "edge: spoofed bank mail",
      input: `Authentication-Results: mx; spf=softfail; dkim=none; dmarc=fail
From: "support@bank.example" <alert@cheap-mail.example>
Reply-To: help@other.example
Subject: Verify your account`,
      expect: (s) =>
        s.includes("SPF is softfail") &&
        s.includes("DMARC is fail") &&
        s.includes("Replies go to other.example") &&
        s.includes("display name shows bank.example"),
    },
    {
      name: "edge: folded header lines",
      input: "Subject: a very\n long subject\nFrom: x@y.z",
      expect: (s) => s.includes("Subject: a very long subject"),
    },
    { name: "invalid: no headers", input: "hello there", error: "no headers" },
  ],
};
export default def;
