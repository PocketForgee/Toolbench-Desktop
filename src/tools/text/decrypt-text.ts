import type { ToolDef } from "../../core/types";
import { open } from "../_lib/seal";

type Opt = { password: string };

const def: ToolDef<string, string, Opt> = {
  id: "decrypt-text",
  name: "Decrypt Text",
  category: "Text & writing",
  template: "text",
  keywords: ["decrypt text", "unlock text", "open secret message", "aes decrypt", "decipher"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Opens text locked with Encrypt Text (it starts with UTK1.), given the same password. A changed letter or a wrong password is caught, never shown as garbage.",
  options: {
    defaults: { password: "" },
    fields: [{ key: "password", label: "Password", type: "text" }],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    return open(text, typeof o.password === "string" ? o.password : "");
  },
  examples: [
    {
      name: "a locked message",
      input: "UTK1.BwcHBwcHBwcHBwcHBwcHBwkJCQkJCQkJCQkJCfEk6LNVvqay3PxT1N4hC19kvljAnrilyC8jq19A8A",
      opts: { password: "correct horse" },
      expect: "Meet at 6 🙂",
    },
    {
      name: "invalid: wrong password",
      input: "UTK1.BwcHBwcHBwcHBwcHBwcHBwkJCQkJCQkJCQkJCfEk6LNVvqay3PxT1N4hC19kvljAnrilyC8jq19A8A",
      opts: { password: "Correct horse" },
      error: "Wrong password",
    },
    { name: "invalid: not locked text", input: "hello", opts: { password: "x" }, error: "starts with UTK1" },
  ],
};
export default def;
