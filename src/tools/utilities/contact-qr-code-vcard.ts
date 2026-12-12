import type { ToolDef } from "../../core/types";
import { matrixSvg, qrMatrix, vcard, type Contact } from "../_lib/qr";

type Opt = Contact;

// A vCard 3.0 in a QR code: phone cameras offer "Add contact". Error correction Low keeps a full card scannable.
const def: ToolDef<null, string, Opt> = {
  id: "contact-qr-code-vcard",
  name: "Contact QR Code (vCard)",
  category: "Utilities",
  template: "generator",
  image: { name: "contact-qr", scale: 1 },
  keywords: ["vcard qr code", "contact qr", "business card qr", "share contact", "vcf qr", "add to contacts qr"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Put your contact details in a QR code: scanning it offers to save you to the phone's contacts. Good on business cards, badges and email signatures.",
  options: {
    defaults: {
      first: "Asha",
      last: "Rao",
      org: "Rao & Sons",
      title: "Partner",
      phone: "+91 98765 43210",
      work: "",
      email: "asha@example.com",
      url: "https://example.com",
      street: "",
      city: "Pune",
      region: "",
      zip: "",
      country: "India",
      note: "",
    },
    fields: [
      { key: "first", label: "First name", type: "text" },
      { key: "last", label: "Last name", type: "text" },
      { key: "org", label: "Organisation", type: "text" },
      { key: "title", label: "Job title", type: "text" },
      { key: "phone", label: "Mobile", type: "text" },
      { key: "work", label: "Work phone", type: "text" },
      { key: "email", label: "Email", type: "text" },
      { key: "url", label: "Website", type: "text" },
      { key: "street", label: "Street", type: "text" },
      { key: "city", label: "City", type: "text" },
      { key: "region", label: "State or region", type: "text" },
      { key: "zip", label: "Postcode", type: "text" },
      { key: "country", label: "Country", type: "text" },
      { key: "note", label: "Note", type: "text", multiline: true },
    ],
  },
  async run(_, o) {
    const card = vcard(o);
    const name =
      [o.first, o.last]
        .map((s) => String(s ?? "").trim())
        .filter(Boolean)
        .join(" ") || String(o.org ?? "").trim();
    return matrixSvg(await qrMatrix(card, "L"), 8, "#000000", "#ffffff", [name]);
  },
  examples: [
    { name: "name under the code", input: null, expect: (s) => s.startsWith("<svg") && s.includes(">Asha Rao</text>") },
    {
      name: "organisation only",
      input: null,
      opts: { first: "", last: "" },
      expect: (s) => s.includes(">Rao &amp; Sons</text>"),
    },
    {
      name: "edge: long note still fits",
      input: null,
      opts: { note: "Open Mon–Sat, 9 to 6. ".repeat(20) },
      expect: (s) => s.startsWith("<svg"),
    },
    { name: "invalid: no name", input: null, opts: { first: "", last: "", org: "" }, error: "Add a name" },
    { name: "invalid: bad email", input: null, opts: { email: "asha@" }, error: "email address" },
  ],
};
export default def;
