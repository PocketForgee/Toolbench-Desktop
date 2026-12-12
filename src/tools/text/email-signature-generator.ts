import { ToolError, type ToolDef } from "../../core/types";
import { htmlEncode } from "../_lib/codec";
import { colorOpt, hex } from "../_lib/color";

type Opt = {
  name: string;
  title: string;
  company: string;
  phone: string;
  email: string;
  website: string;
  accent: string;
  format: "html" | "text";
};

const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");

const def: ToolDef<null, string, Opt> = {
  id: "email-signature-generator",
  name: "Email Signature Generator",
  category: "Text & writing",
  template: "generator",
  keywords: [
    "email signature",
    "gmail signature",
    "outlook signature",
    "html signature",
    "signature template",
    "business signature",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A tidy email signature in HTML (inline styles and a table, so Gmail and Outlook keep the layout) or plain text. Paste the HTML into your mail app's signature settings.",
  options: {
    defaults: {
      name: "Asha Rao",
      title: "Product Designer",
      company: "Brightline",
      phone: "+91 98765 43210",
      email: "asha@brightline.example",
      website: "brightline.example",
      accent: "#2563eb",
      format: "html",
    },
    fields: [
      { key: "name", label: "Name", type: "text" },
      { key: "title", label: "Job title", type: "text" },
      { key: "company", label: "Company", type: "text" },
      { key: "phone", label: "Phone", type: "text" },
      { key: "email", label: "Email", type: "text" },
      { key: "website", label: "Website", type: "text" },
      { key: "accent", label: "Accent color", type: "color" },
      {
        key: "format",
        label: "Format",
        type: "segmented",
        choices: [
          ["html", "HTML"],
          ["text", "Plain text"],
        ],
      },
    ],
  },
  async run(_, o) {
    const name = s(o.name);
    if (!name) throw new ToolError("Add your name.");
    const email = s(o.email);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new ToolError(`${email} doesn't look like an email address.`);
    const site = s(o.website)
      .replace(/^https?:\/\//i, "")
      .replace(/\/$/, "");
    const role = [s(o.title), s(o.company)].filter(Boolean).join(", ");
    if (o.format === "text")
      return ["--", name, role, [s(o.phone), email, site].filter(Boolean).join(" | ")].filter(Boolean).join("\n");
    const accent = hex({ ...colorOpt(o.accent, "accent color"), a: 1 });
    const e = (t: string) => htmlEncode(t);
    const links = [
      s(o.phone) &&
        `<a href="tel:${e(s(o.phone).replace(/[^\d+]/g, ""))}" style="color:#374151;text-decoration:none">${e(s(o.phone))}</a>`,
      email && `<a href="mailto:${e(email)}" style="color:#374151;text-decoration:none">${e(email)}</a>`,
      site && `<a href="https://${e(site)}" style="color:${accent};text-decoration:none">${e(site)}</a>`,
    ].filter(Boolean);
    return [
      `<table cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#374151">`,
      `  <tr>`,
      `    <td style="border-left:3px solid ${accent};padding-left:12px">`,
      `      <div style="font-size:16px;font-weight:bold;color:#111827">${e(name)}</div>`,
      role ? `      <div>${e(role)}</div>` : "",
      links.length
        ? `      <div style="padding-top:4px">${links.join(' <span style="color:#9ca3af">|</span> ')}</div>`
        : "",
      `    </td>`,
      `  </tr>`,
      `</table>`,
    ]
      .filter(Boolean)
      .join("\n");
  },
  preview: (out, o) =>
    o.format === "text"
      ? []
      : [
          {
            style: { minHeight: "120px" },
            label: "Preview",
            doc: `<!DOCTYPE html><meta charset="utf-8"><body style="margin:16px;background:#fff">${out}</body>`,
          },
        ],
  examples: [
    {
      name: "an HTML signature",
      input: null,
      expect: (s) =>
        s.startsWith('<table cellpadding="0"') &&
        s.includes("border-left:3px solid #2563eb") &&
        s.includes('<a href="tel:+919876543210"') &&
        s.includes('href="https://brightline.example"') &&
        s.includes("Product Designer, Brightline"),
    },
    {
      name: "edge: plain text, HTML characters kept as typed",
      input: null,
      opts: { format: "text", company: "R&D <Labs>", phone: "", website: "" },
      expect: "--\nAsha Rao\nProduct Designer, R&D <Labs>\nasha@brightline.example",
    },
    {
      name: "edge: names are escaped in HTML",
      input: null,
      opts: { name: "Tom <b>" },
      expect: (s) => s.includes("Tom &lt;b&gt;"),
    },
    { name: "invalid: bad email", input: null, opts: { email: "asha.example" }, error: "doesn't look like an email" },
  ],
};
export default def;
