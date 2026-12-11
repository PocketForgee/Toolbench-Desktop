import type { ToolDef } from "../../core/types";
import { base64Decode, fromUtf8 } from "../_lib/codec";

const def: ToolDef<string, string> = {
  id: "base64-decoder",
  name: "Base64 Decoder",
  category: "Developer",
  template: "text",
  keywords: ["base64", "decode", "atob", "data uri", "url-safe"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Base64 back to text. Takes standard or URL-safe, with or without padding.",
  async run(text) {
    return fromUtf8(base64Decode(text), "This Base64");
  },
  examples: [
    { name: "RFC 4648 vector", input: "Zm9vYmFy", expect: "foobar" },
    { name: "edge: URL-safe, no padding, line breaks", input: "aMOpbGxv\nIPCfkYs", expect: "héllo 👋" },
    { name: "invalid: not Base64", input: "abc$", error: "Not Base64" },
    { name: "invalid: binary, not text", input: "/w==", error: "binary data" },
  ],
};
export default def;
