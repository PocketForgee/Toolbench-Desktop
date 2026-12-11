import { ToolError, type ToolDef } from "../../core/types";
import { base64Decode, fromUtf8 } from "../_lib/codec";

const CLAIMS: Record<string, string> = { iat: "Issued", nbf: "Not before", exp: "Expires", auth_time: "Signed in" };

function part(seg: string, what: string): Record<string, unknown> {
  let json: unknown;
  try {
    json = JSON.parse(fromUtf8(base64Decode(seg), `The ${what}`));
  } catch (e) {
    if (e instanceof ToolError) throw new ToolError(`The ${what} isn't Base64url JSON. ${e.message}`);
    throw new ToolError(`The ${what} isn't JSON.`);
  }
  if (!json || typeof json !== "object" || Array.isArray(json))
    throw new ToolError(`The ${what} must be a JSON object.`);
  return json as Record<string, unknown>;
}

const utc = (sec: number) => new Date(sec * 1000).toISOString().replace("T", " ").replace(".000Z", " UTC");

const def: ToolDef<string, string> = {
  id: "jwt-decoder",
  name: "JWT Decoder",
  category: "Developer",
  template: "text",
  keywords: ["jwt", "json web token", "decode", "bearer", "claims", "exp", "oauth", "id token"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Shows a JWT's header, payload and dates. The signature isn't checked: that needs the key.",
  async run(text) {
    const token = text.trim().replace(/^Bearer\s+/i, "");
    if (!token) return "";
    const segs = token.split(".");
    if (segs.length !== 3 && segs.length !== 5)
      throw new ToolError("A JWT has three parts separated by dots: header.payload.signature.");
    if (segs.length === 5)
      throw new ToolError("This is an encrypted JWT (JWE); its payload can't be read without the key.");
    const header = part(segs[0]!, "header");
    const payload = part(segs[1]!, "payload");
    const dates = Object.entries(CLAIMS)
      .filter(
        ([k]) => typeof payload[k] === "number" && Number.isFinite(payload[k]) && Math.abs(payload[k] as number) < 1e11,
      )
      .map(([k, label]) => `${label} (${k}): ${utc(payload[k] as number)}`);
    return [
      "Header",
      JSON.stringify(header, null, 2),
      "",
      "Payload",
      JSON.stringify(payload, null, 2),
      ...(dates.length ? ["", ...dates] : []),
      "",
      segs[2] ? `Signature: ${header.alg ?? "unknown"}, not checked` : "Signature: none (alg none)",
    ].join("\n");
  },
  examples: [
    {
      name: "the jwt.io sample",
      input:
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c",
      expect: (o) =>
        o.includes('"name": "John Doe"') &&
        o.includes("Issued (iat): 2018-01-18 01:30:22 UTC") &&
        o.includes("HS256, not checked"),
    },
    {
      name: "edge: Bearer prefix and unicode claims",
      input: "Bearer eyJhbGciOiJub25lIn0.eyJuYW1lIjoiSm9zw6kifQ.",
      expect: (o) => o.includes('"name": "José"') && o.includes("alg none"),
    },
    { name: "invalid: two parts", input: "abc.def", error: "three parts" },
    { name: "invalid: payload not JSON", input: "eyJhbGciOiJub25lIn0.bm90IGpzb24.", error: "isn't JSON" },
  ],
};
export default def;
