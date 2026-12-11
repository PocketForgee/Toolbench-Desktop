import { ToolError, type ToolDef } from "../../core/types";
import { base64Decode, base64Encode, hexDecode, hexEncode, utf8 } from "../_lib/codec";
import { hmacOf, isAlgo, type Algo } from "../_lib/hash";

type Opt = { algo: Algo; key: string; keyAs: "text" | "hex" | "base64"; out: "hex" | "base64" };

const def: ToolDef<string, string, Opt> = {
  id: "hmac-generator",
  name: "HMAC Generator",
  category: "Security",
  template: "text",
  keywords: ["hmac", "hmac-sha256", "signature", "webhook signature", "message authentication", "keyed hash"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "HMAC of a message with your secret key: the signature webhooks and APIs use. Check a webhook by signing its body.",
  options: {
    defaults: { algo: "sha256", key: "", keyAs: "text", out: "hex" },
    fields: [
      { key: "key", label: "Secret key", type: "text", placeholder: "whsec_…" },
      {
        key: "keyAs",
        label: "Key is",
        type: "segmented",
        choices: [
          ["text", "Text"],
          ["hex", "Hex"],
          ["base64", "Base64"],
        ],
      },
      {
        key: "algo",
        label: "Hash",
        type: "select",
        choices: [
          ["sha256", "SHA-256"],
          ["sha384", "SHA-384"],
          ["sha512", "SHA-512"],
          ["sha1", "SHA-1"],
          ["md5", "MD5"],
          ["sha3-256", "SHA3-256"],
        ],
      },
      {
        key: "out",
        label: "Show as",
        type: "segmented",
        choices: [
          ["hex", "hex"],
          ["base64", "Base64"],
        ],
      },
    ],
  },
  async run(text, o) {
    const k = typeof o.key === "string" ? o.key : "";
    if (!k) throw new ToolError("Enter the secret key.");
    const key = o.keyAs === "hex" ? hexDecode(k) : o.keyAs === "base64" ? base64Decode(k) : utf8(k);
    const mac = await hmacOf(isAlgo(o.algo) ? o.algo : "sha256", key, utf8(text));
    return o.out === "base64" ? base64Encode(mac) : hexEncode(mac);
  },
  examples: [
    {
      name: "RFC 4231 test 2",
      input: "what do ya want for nothing?",
      opts: { key: "Jefe" },
      expect: "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843",
    },
    {
      name: "edge: hex key, SHA-512 (RFC 4231 test 1)",
      input: "Hi There",
      opts: { key: "0b".repeat(20), keyAs: "hex", algo: "sha512" },
      expect:
        "87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854",
    },
    {
      name: "edge: Base64 out",
      input: "",
      opts: { key: "k", out: "base64" },
      expect: (s) => /^[A-Za-z0-9+/]{43}=$/.test(s),
    },
    { name: "invalid: no key", input: "hello", error: "secret key" },
  ],
};
export default def;
