import type { ToolDef } from "../../core/types";
import { base64Encode, hexEncode } from "../_lib/codec";
import { randomBytes, randomString } from "../_lib/random";

// What each framework expects, from its own docs.
const KINDS = {
  jwt: { label: "JWT HS256 secret", make: () => base64Encode(randomBytes(32), true) },
  aes: { label: "AES-256 key (hex)", make: () => hexEncode(randomBytes(32)) },
  // Django's get_random_secret_key(): 50 characters from this set.
  django: {
    label: "Django SECRET_KEY",
    make: () => randomString("abcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*(-_=+)", 50),
  },
  // php artisan key:generate: 32 random bytes, base64, with a prefix.
  laravel: { label: "Laravel APP_KEY", make: () => "base64:" + base64Encode(randomBytes(32)) },
  // rails secret: 64 random bytes as hex.
  rails: { label: "Rails secret_key_base", make: () => hexEncode(randomBytes(64)) },
  nextauth: { label: "Auth.js / NextAuth secret", make: () => base64Encode(randomBytes(32)) },
};
type Opt = { kind: keyof typeof KINDS; env: boolean };

const ENV: Record<keyof typeof KINDS, string> = {
  jwt: "JWT_SECRET",
  aes: "ENCRYPTION_KEY",
  django: "SECRET_KEY",
  laravel: "APP_KEY",
  rails: "SECRET_KEY_BASE",
  nextauth: "AUTH_SECRET",
};

const def: ToolDef<null, string, Opt> = {
  id: "secret-key-generator",
  name: "Secret Key Generator",
  category: "Developer",
  template: "generator",
  keywords: ["secret key", "app key", "jwt secret", "django secret", "laravel app_key", "encryption key", "env"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about: "Secret keys in the exact form Django, Laravel, Rails, Auth.js, JWT and AES expect, ready for a .env file.",
  options: {
    defaults: { kind: "jwt", env: false },
    fields: [
      { key: "kind", label: "For", type: "select", choices: Object.entries(KINDS).map(([k, v]) => [k, v.label]) },
      { key: "env", label: "As a .env line", type: "toggle" },
    ],
  },
  async run(_, o) {
    const k = Object.hasOwn(KINDS, o.kind) ? o.kind : "jwt";
    const key = KINDS[k].make();
    return o.env === true ? `${ENV[k]}=${/[^\w:+/=-]/.test(key) ? JSON.stringify(key) : key}` : key;
  },
  examples: [
    { name: "JWT secret, 256 bits", input: null, expect: (s) => /^[A-Za-z0-9_-]{43}$/.test(s) },
    {
      name: "edge: Laravel as a .env line",
      input: null,
      opts: { kind: "laravel", env: true },
      expect: (s) => /^APP_KEY=base64:[A-Za-z0-9+/]{43}=$/.test(s),
    },
    {
      name: "edge: Django key is quoted in .env",
      input: null,
      opts: { kind: "django", env: true },
      expect: (s) => /^SECRET_KEY=".{50}"$/.test(s) || /^SECRET_KEY=[\w-]{50}$/.test(s),
    },
    { name: "edge: Rails, 128 hex", input: null, opts: { kind: "rails" }, expect: (s) => /^[0-9a-f]{128}$/.test(s) },
  ],
};
export default def;
