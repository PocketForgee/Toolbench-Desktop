import type { ToolDef } from "../../core/types";
import { seal } from "../_lib/seal";

type Opt = { password: string };

const def: ToolDef<string, string, Opt> = {
  id: "encrypt-text",
  name: "Encrypt Text",
  category: "Text & writing",
  template: "text",
  keywords: ["encrypt text", "password protect text", "aes", "secret message", "lock text", "cipher"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Locks text with a password (AES-256-GCM, key from 600,000 rounds of PBKDF2). Share the result anywhere; only Decrypt Text with the same password opens it. A lost password can't be recovered.",
  options: {
    defaults: { password: "" },
    fields: [
      {
        key: "password",
        label: "Password",
        type: "text",
        placeholder: "A long phrase is strongest",
        hint: "Never stored or sent anywhere",
      },
    ],
  },
  async run(text, o) {
    if (!text) return "";
    return seal(text, typeof o.password === "string" ? o.password : "");
  },
  examples: [
    {
      name: "locks and opens again",
      input: "Meet at 6 🙂",
      opts: { password: "correct horse" },
      expect: (s) => /^UTK1\.[\w-]{60,}$/.test(s),
    },
    { name: "edge: empty text", input: "", opts: { password: "x" }, expect: "" },
    { name: "invalid: no password", input: "secret", error: "Enter a password" },
  ],
};
export default def;
