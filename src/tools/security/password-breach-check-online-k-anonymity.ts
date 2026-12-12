import { ToolError, type ToolDef } from "../../core/types";
import { utf8 } from "../_lib/codec";
import { hasher } from "../_lib/hash";
import { net } from "../_lib/online";

const hex = (b: Uint8Array) =>
  Array.from(b, (x) => x.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();

/** k-anonymity: only the first 5 of the 40 SHA-1 hex digits leave the phone. */
export async function sha1Parts(password: string): Promise<[prefix: string, suffix: string]> {
  const h = hex((await hasher("sha1"))(utf8(password)));
  return [h.slice(0, 5), h.slice(5)];
}

const def: ToolDef<string, string, Record<string, never>> = {
  id: "password-breach-check-online-k-anonymity",
  name: "Password Breach Check (online, k-anonymity)",
  category: "Security",
  template: "text",
  online: true,
  action: "Check",
  secret: true,
  keywords: [
    "have i been pwned",
    "password leaked",
    "breached password",
    "pwned passwords",
    "is my password safe",
    "data breach check",
  ],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Tells you whether a password has appeared in known data breaches. Needs internet to check against the breach list. Nothing else leaves the phone: only the first 5 characters of the password's SHA-1 hash are sent (Have I Been Pwned's k-anonymity range search), never the password.",
  async run(input, _o, ctx) {
    if (!input) return "";
    if (input.length > 1024) throw new ToolError("That's too long to be a password.");
    const [prefix, suffix] = await sha1Parts(input);
    const r = await net(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { "Add-Padding": "true" },
      signal: ctx.signal,
      what: "the breach list",
    });
    const line = (await r.text()).split(/\r?\n/).find((l) => l.slice(0, 35).toUpperCase() === suffix);
    const count = line ? parseInt(line.slice(36), 10) || 0 : 0;
    return count > 0
      ? `Found in breaches ${count.toLocaleString("en-US")} times.\n\nDon't use this password anywhere. Attackers try leaked passwords first. If you use it, change it now.`
      : "Not found in any known breach.\n\nThat's good, but it doesn't make it strong: check it with Password Strength Checker too.";
  },
  examples: [
    {
      name: "a leaked password is found with its count",
      input: "password",
      fetch: {
        "range/5BAA6": "0018A45C4D1DEF81644B54AB7F969B88D65:2\r\n1E4C9B93F3F0682250B6CF8331B7EE68FD8:9545824\r\n",
      },
      expect: (o: unknown) => String(o).startsWith("Found in breaches 9,545,824 times."),
    },
    {
      name: "edge: padding lines with count 0 don't count as found",
      input: "password",
      fetch: { "range/5BAA6": "1E4C9B93F3F0682250B6CF8331B7EE68FD8:0\r\n" },
      expect: (o: unknown) => String(o).startsWith("Not found"),
    },
    { name: "invalid: offline", input: "hunter2", error: "internet" },
  ],
};
export default def;
