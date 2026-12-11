import { ToolError, type ToolDef } from "../../core/types";

type Opt = { message: string };

const def: ToolDef<string, string, Opt> = {
  id: "whatsapp-click-to-chat-link",
  name: "WhatsApp Click-to-Chat Link",
  category: "Social",
  template: "text",
  keywords: ["whatsapp link", "wa.me", "click to chat", "whatsapp chat link", "whatsapp business link", "message link"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A wa.me link that opens a WhatsApp chat with a number, message typed in, without saving the contact. Put it on a site, a QR code or a bio. Enter the number with its country code.",
  options: {
    defaults: { message: "" },
    fields: [
      {
        key: "message",
        label: "Message (optional)",
        type: "text",
        multiline: true,
        placeholder: "Hi, I'd like to order…",
      },
    ],
  },
  async run(text, o) {
    const raw = text.trim();
    if (!raw) return "";
    let d = raw.replace(/[\s().-]/g, "");
    if (/[^+\d]/.test(d)) throw new ToolError("A phone number has only digits, spaces, dashes and brackets.");
    d = d.replace(/^\+/, "").replace(/^00/, "");
    if (raw.replace(/\s/g, "").startsWith("0") && !raw.startsWith("00"))
      throw new ToolError("Start with the country code (91 for India, 44 for the UK, 1 for the US) instead of 0.");
    if (d.length < 8 || d.length > 15)
      throw new ToolError("That's not a full international number: it needs 8–15 digits with the country code.");
    const msg = typeof o.message === "string" ? o.message.trim() : "";
    return `https://wa.me/${d}${msg ? `?text=${encodeURIComponent(msg)}` : ""}`;
  },
  examples: [
    {
      name: "number and message",
      input: "+91 98765-43210",
      opts: { message: "Hi! Is the 2BHK still free?" },
      expect: "https://wa.me/919876543210?text=Hi!%20Is%20the%202BHK%20still%20free%3F",
    },
    { name: "edge: 00 prefix", input: "0044 20 7946 0958", expect: "https://wa.me/442079460958" },
    { name: "invalid: local number", input: "098765 43210", error: "country code" },
  ],
};
export default def;
