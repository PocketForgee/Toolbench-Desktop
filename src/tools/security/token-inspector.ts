import type { ToolDef } from "../../core/types";
import { base64Decode, fromUtf8 } from "../_lib/codec";
import { relative } from "../_lib/time";

type Kind = [re: RegExp, name: string, secret: boolean, revoke?: string];

// Prefixes from each service's documentation. Order matters: sk-ant- before sk-.
const KINDS: Kind[] = [
  [/^ghp_[A-Za-z0-9]{36}$/, "GitHub personal access token (classic)", true, "github.com/settings/tokens"],
  [
    /^github_pat_\w{82}$/,
    "GitHub fine-grained personal access token",
    true,
    "github.com/settings/personal-access-tokens",
  ],
  [/^gho_[A-Za-z0-9]{36}$/, "GitHub OAuth access token", true, "github.com/settings/applications"],
  [/^ghu_[A-Za-z0-9]{36}$/, "GitHub App user token", true],
  [/^ghs_[A-Za-z0-9]{36}$/, "GitHub App installation token (expires within an hour)", true],
  [/^ghr_[A-Za-z0-9]{36,76}$/, "GitHub refresh token", true],
  [/^glpat-[\w-]{20,}$/, "GitLab personal access token", true, "your GitLab profile → Access tokens"],
  [/^xoxb-[\w-]+$/, "Slack bot token", true, "api.slack.com/apps → your app → OAuth"],
  [/^xox[pe]-[\w-]+$/, "Slack user token", true, "api.slack.com/apps"],
  [/^xapp-[\w-]+$/, "Slack app-level token", true, "api.slack.com/apps"],
  [
    /^https:\/\/hooks\.slack\.com\/services\/\S+$/,
    "Slack incoming webhook URL",
    true,
    "the app's Incoming Webhooks page",
  ],
  [
    /^https:\/\/(discord|discordapp)\.com\/api\/webhooks\/\S+$/,
    "Discord webhook URL",
    true,
    "the channel's Integrations settings",
  ],
  [/^sk_live_\w{10,}$/, "Stripe secret key (live mode)", true, "dashboard.stripe.com/apikeys"],
  [/^sk_test_\w{10,}$/, "Stripe secret key (test mode)", true, "dashboard.stripe.com/test/apikeys"],
  [/^rk_(live|test)_\w{10,}$/, "Stripe restricted key", true, "dashboard.stripe.com/apikeys"],
  [/^pk_(live|test)_\w{10,}$/, "Stripe publishable key: safe in web pages", false],
  [/^whsec_\w{10,}$/, "Stripe webhook signing secret", true, "dashboard.stripe.com/webhooks"],
  [
    /^(AKIA|ABIA|ACCA)[A-Z0-9]{16}$/,
    "AWS access key ID (long-term). The secret key is a separate 40-character string",
    true,
    "IAM → Users → Security credentials",
  ],
  [/^ASIA[A-Z0-9]{16}$/, "AWS temporary access key ID (from STS)", true],
  [/^AIza[\w-]{35}$/, "Google API key", true, "console.cloud.google.com/apis/credentials"],
  [/^ya29\.[\w-]+$/, "Google OAuth access token (expires within an hour)", true],
  [/^sk-ant-(api|admin)\d\d-[\w-]{20,}$/, "Anthropic API key", true, "console.anthropic.com/settings/keys"],
  [/^sk-(proj|svcacct|admin)-[\w-]{20,}$/, "OpenAI API key", true, "platform.openai.com/api-keys"],
  [/^sk-[A-Za-z0-9]{32,}$/, "OpenAI API key (older format)", true, "platform.openai.com/api-keys"],
  [/^hf_[A-Za-z]{34}$/, "Hugging Face access token", true, "huggingface.co/settings/tokens"],
  [/^npm_[A-Za-z0-9]{36}$/, "npm access token", true, "npmjs.com → Access Tokens"],
  [/^pypi-[\w-]{50,}$/, "PyPI API token", true, "pypi.org/manage/account/token"],
  [/^SG\.[\w-]{22}\.[\w-]{43}$/, "SendGrid API key", true, "app.sendgrid.com/settings/api_keys"],
  [/^SK[0-9a-f]{32}$/, "Twilio API key SID", true, "console.twilio.com → API keys"],
  [/^AC[0-9a-f]{32}$/, "Twilio account SID: an ID, not a secret", false],
  [/^shp(at|ss|ca|pa)_[0-9a-f]{32}$/, "Shopify access token", true, "the app's settings in Shopify admin"],
  [/^dop_v1_[0-9a-f]{64}$/, "DigitalOcean personal access token", true, "cloud.digitalocean.com/account/api/tokens"],
  [/^\d{8,10}:[\w-]{35}$/, "Telegram bot token", true, "@BotFather → /revoke"],
  [/^-----BEGIN [A-Z ]*PRIVATE KEY-----/, "Private key", true, "wherever this key is trusted; make a new pair"],
  [
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    "UUID: usually an ID, though some services use one as a key",
    false,
  ],
];

const mask = (t: string) =>
  t.length <= 12
    ? "•".repeat(t.length)
    : `${t.slice(0, Math.min(8, t.indexOf("_") + 1 || 4, t.length - 8))}…${t.slice(-4)}`;

function json(seg: string): Record<string, unknown> | undefined {
  try {
    const v: unknown = JSON.parse(fromUtf8(base64Decode(seg)));
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

function jwt(t: string, now: number): string[] | undefined {
  const segs = t.split(".");
  if (segs.length !== 3) return undefined;
  const head = json(segs[0]!);
  const body = json(segs[1]!);
  if (!head || !body || typeof head.alg !== "string") return undefined;
  const out = [`Type: JSON Web Token, signed with ${head.alg}`];
  const str = (k: string) => (typeof body[k] === "string" ? [`${k}: ${String(body[k])}`] : []);
  out.push(
    ...str("iss"),
    ...str("sub"),
    ...(typeof body.aud === "string" || Array.isArray(body.aud) ? [`aud: ${[body.aud].flat().join(", ")}`] : []),
  );
  const exp =
    typeof body.exp === "number" && Number.isFinite(body.exp) && Math.abs(body.exp) < 1e11
      ? body.exp * 1000
      : undefined;
  if (exp !== undefined)
    out.push(
      exp < now
        ? `Expired ${relative(exp, now)} (${new Date(exp).toISOString()})`
        : `Expires ${relative(exp, now)} (${new Date(exp).toISOString()})`,
    );
  else out.push("No expiry (exp): it stays valid until the signing key changes.");
  if (/^none$/i.test(head.alg)) out.push("Warning: alg none means it isn't signed. Servers must reject it.");
  if (/^HS/.test(head.alg)) out.push("Signed with a shared secret: anyone who can verify it can also forge it.");
  out.push(
    exp !== undefined && exp < now
      ? "Secret: no longer, once expired."
      : "Secret: yes, it works as a password until it expires.",
  );
  return out;
}

const def: ToolDef<string, string> = {
  id: "token-inspector",
  name: "Token Inspector",
  category: "Security",
  template: "text",
  keywords: ["api key", "token type", "leaked secret", "jwt expiry", "github token", "aws key", "what is this key"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Says what a pasted token or key is (GitHub, AWS, Stripe, Slack, Google, OpenAI, Anthropic, JWT and more), whether it's a secret, and where to revoke it if it leaked. Nothing leaves your device.",
  async run(text) {
    const t = text.trim().replace(/^(authorization:\s*)?(bearer|token)\s+/i, "");
    if (!t) return "";
    const basic = /^(?:authorization:\s*)?basic\s+([A-Za-z0-9+/=]+)$/i.exec(t);
    if (basic) {
      let pair = "";
      try {
        pair = fromUtf8(base64Decode(basic[1]!));
      } catch {
        /* falls through to unknown */
      }
      const at = pair.indexOf(":");
      if (at >= 0)
        return [
          "Type: HTTP Basic authorization",
          `User: ${pair.slice(0, at)}`,
          `Password: ${pair.length - at - 1} characters, hidden. Base64 is not encryption: this header is the password.`,
          "Secret: yes.",
        ].join("\n");
    }
    const jwtLines = jwt(t, Date.now());
    if (jwtLines) return jwtLines.join("\n");
    const k = KINDS.find(([re]) => re.test(t));
    if (!k) {
      const set = /^[0-9a-f]+$/i.test(t)
        ? "hex"
        : /^[\w-]+$/.test(t)
          ? "letters, digits, - and _"
          : /^[A-Za-z0-9+/=]+$/.test(t)
            ? "Base64"
            : "mixed characters";
      return `Not a format I recognise: ${[...t].length} characters, ${set}. Treat it as a secret if it came from a config file or a header.`;
    }
    const [, name, secret, revoke] = k;
    return [
      `Type: ${name}`,
      `Token: ${secret ? mask(t) : t.length > 80 ? t.slice(0, 77) + "…" : t} (${t.length} characters)`,
      secret ? "Secret: yes. Anyone who has it can use it as you." : "Secret: no.",
      ...(secret
        ? [`If it was shared or committed, revoke it${revoke ? ` at ${revoke}` : ""} and make a new one.`]
        : []),
    ].join("\n");
  },
  examples: [
    {
      name: "a GitHub token",
      // Built from parts so secret scanners don't flag the sample.
      input: "gh" + "p_" + "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8",
      expect:
        "Type: GitHub personal access token (classic)\nToken: ghp_…Q7r8 (40 characters)\nSecret: yes. Anyone who has it can use it as you.\nIf it was shared or committed, revoke it at github.com/settings/tokens and make a new one.",
    },
    {
      name: "edge: an expired JWT with Bearer",
      input: "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhbmEiLCJleHAiOjE1MTYyMzkwMjJ9.x",
      expect: (s) =>
        s.startsWith("Type: JSON Web Token, signed with HS256\nsub: ana\nExpired") &&
        s.includes("2018-01-18T01:30:22.000Z"),
    },
    {
      name: "edge: Basic auth hides the password",
      input: "Authorization: Basic YW5hOmh1bnRlcjI=",
      expect: (s) => s.includes("User: ana") && s.includes("Password: 7 characters") && !s.includes("hunter2"),
    },
    {
      name: "edge: a publishable key isn't secret",
      input: "pk_" + "test_" + "51Habc123def456ghi789",
      expect: (s) => s.includes("Secret: no.") && s.includes("pk_test_51Habc123def456ghi789"),
    },
    { name: "invalid: unknown", input: "hello", expect: (s) => s.startsWith("Not a format I recognise: 5 characters") },
  ],
};
export default def;
