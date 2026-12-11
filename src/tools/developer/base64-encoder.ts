import type { ToolDef } from "../../core/types";
import { base64Encode, utf8 } from "../_lib/codec";

type Opt = { variant: "standard" | "url"; wrap: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "base64-encoder",
  name: "Base64 Encoder",
  category: "Developer",
  template: "text",
  keywords: ["base64", "encode", "btoa", "data uri", "binary to text", "mime"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Text to Base64, as UTF-8. URL-safe without padding on request.",
  options: {
    defaults: { variant: "standard", wrap: false },
    fields: [
      {
        key: "variant",
        label: "Alphabet",
        type: "segmented",
        choices: [
          ["standard", "Standard"],
          ["url", "URL-safe"],
        ],
      },
      { key: "wrap", label: "Wrap at 76 characters", type: "toggle", hint: "For email (MIME)" },
    ],
  },
  async run(text, o) {
    const s = base64Encode(utf8(text), o.variant === "url");
    return o.wrap === true ? (s.match(/.{1,76}/g) ?? [""]).join("\n") : s;
  },
  examples: [
    { name: "RFC 4648 vector", input: "foobar", expect: "Zm9vYmFy" },
    { name: "edge: unicode as UTF-8", input: "héllo 👋", expect: "aMOpbGxvIPCfkYs=" },
    { name: "edge: URL-safe has no + / or =", input: "\u00fb\u00ff", opts: { variant: "url" }, expect: "w7vDvw" },
    { name: "edge: empty", input: "", expect: "" },
  ],
};
export default def;
