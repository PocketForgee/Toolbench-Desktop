import { ToolError, type ToolDef } from "../../core/types";
import { base64Encode, utf8 } from "../_lib/codec";
import { hmacOf } from "../_lib/hash";

type Opt = { alg: "HS256" | "HS384" | "HS512"; secret: string; iat: boolean; exp: number };

const HASH = { HS256: "sha256", HS384: "sha384", HS512: "sha512" } as const;
const b64url = (b: Uint8Array) => base64Encode(b, true);

const def: ToolDef<string, string, Opt> = {
  id: "jwt-generator-signer",
  name: "JWT Generator / Signer",
  category: "Developer",
  template: "text",
  keywords: ["jwt", "json web token", "sign jwt", "hs256", "token generator", "bearer token"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Signs a JSON payload into a JWT with HS256, HS384 or HS512 and your secret, for testing APIs.",
  options: {
    defaults: { alg: "HS256", secret: "", iat: false, exp: 0 },
    fields: [
      { key: "secret", label: "Secret", type: "text", placeholder: "your-256-bit-secret" },
      {
        key: "alg",
        label: "Algorithm",
        type: "segmented",
        choices: [
          ["HS256", "HS256"],
          ["HS384", "HS384"],
          ["HS512", "HS512"],
        ],
      },
      { key: "iat", label: "Add issued-at (iat) now", type: "toggle" },
      { key: "exp", label: "Expires in (minutes, 0 for none)", type: "number", min: 0, max: 525600, unit: "min" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    let payload: unknown;
    try {
      payload = JSON.parse(text);
    } catch (e) {
      throw new ToolError(`The payload isn't JSON: ${(e as Error).message}`);
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload))
      throw new ToolError("The payload must be a JSON object: { … }.");
    const secret = typeof o.secret === "string" ? o.secret : "";
    if (!secret) throw new ToolError("Enter the secret to sign with.");
    const alg = Object.hasOwn(HASH, o.alg) ? o.alg : "HS256";
    const now = Math.floor(Date.now() / 1000);
    const claims = { ...(payload as Record<string, unknown>) };
    if (o.iat === true) claims.iat = now;
    if (typeof o.exp === "number" && o.exp > 0 && Number.isFinite(o.exp))
      claims.exp = now + Math.round(Math.min(o.exp, 525600) * 60);
    const body = `${b64url(utf8(JSON.stringify({ alg, typ: "JWT" })))}.${b64url(utf8(JSON.stringify(claims)))}`;
    return `${body}.${b64url(await hmacOf(HASH[alg], utf8(secret), utf8(body)))}`;
  },
  examples: [
    {
      name: "the jwt.io sample",
      input: '{"sub":"1234567890","name":"John Doe","iat":1516239022}',
      opts: { secret: "your-256-bit-secret" },
      expect:
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c",
    },
    {
      name: "edge: HS512 with an expiry",
      input: '{"role":"admin"}',
      opts: { secret: "s", alg: "HS512", exp: 60 },
      expect: (t) => {
        const [h, p, s] = t.split(".");
        const claims = JSON.parse(atob(p!.replace(/-/g, "+").replace(/_/g, "/")));
        return JSON.parse(atob(h!)).alg === "HS512" && claims.exp - Date.now() / 1000 > 3500 && s!.length === 86;
      },
    },
    { name: "invalid: not JSON", input: "{sub: 1}", opts: { secret: "s" }, error: "isn't JSON" },
    { name: "invalid: no secret", input: "{}", error: "secret" },
  ],
};
export default def;
