/// <reference types="node" />
// PHASE-03 batch 4: randomness (10k samples: length, alphabet, uniqueness, spread), RFC vectors,
// and generated keys checked by independent parsers (Node's crypto, ssh-keygen).
import { describe, expect, it } from "vitest";
import { createPrivateKey, createPublicKey } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, chmodSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { RunContext, ToolDef } from "../src/core/types";
import { randomIndex } from "../src/tools/_lib/random";
import { totp } from "../src/tools/developer/2fa-code-generator-totp";
import { ulids } from "../src/tools/developer/ulid-generator";
import { sshKey } from "../src/tools/_lib/keys";
import { utf8 } from "../src/tools/_lib/codec";

const mods = import.meta.glob<{ default: ToolDef<unknown, string, Record<string, unknown>> }>("../src/tools/*/*.ts", {
  eager: true,
});
const tool = (id: string) => Object.values(mods).find((m) => m.default?.id === id)!.default;
const ctx = { signal: new AbortController().signal, progress: () => {}, engine: () => Promise.reject() } as RunContext;
const run = (id: string, o: Record<string, unknown> = {}, input: unknown = null) =>
  tool(id).run(input, { ...(tool(id).options?.defaults ?? {}), ...o }, ctx);

/** 10,000 values from the tool, 100 at a time. */
async function sample(id: string, o: Record<string, unknown> = {}) {
  const out: string[] = [];
  while (out.length < 10_000) out.push(...(await run(id, { ...o, count: 100 })).split("\n"));
  return out;
}

describe("randomness over 10,000 samples", () => {
  it("randomIndex is uniform (chi-square, 10 buckets, 100k draws)", () => {
    const n = 100_000,
      seen = new Array(10).fill(0);
    for (let i = 0; i < n; i++) seen[randomIndex(10)]++;
    const chi = seen.reduce((s, x) => s + (x - n / 10) ** 2 / (n / 10), 0);
    expect(chi).toBeLessThan(27.88); // p = 0.001, 9 degrees of freedom
  });

  const cases: [id: string, opts: Record<string, unknown>, shape: RegExp][] = [
    ["uuid-generator", {}, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/],
    ["uuid-generator", { version: "7" }, /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/],
    ["nano-id-generator", {}, /^[A-Za-z0-9_-]{21}$/],
    ["ulid-generator", {}, /^[0-9A-HJKMNP-TV-Z]{26}$/],
    ["random-string-generator", { length: 12, symbols: true }, /^[A-Za-z0-9!#$%&*+\-=?@^_]{12}$/],
    ["random-hex-generator", {}, /^[0-9a-f]{32}$/],
    ["random-base64-key-generator", {}, /^[A-Za-z0-9+/]{43}=$/],
  ];
  it.each(cases)("%s %o: shape and no repeats", async (id, o, shape) => {
    const s = await sample(id, o);
    expect(s.filter((x) => !shape.test(x))).toEqual([]);
    expect(new Set(s).size).toBe(s.length);
  });

  it("every character of the alphabet turns up, evenly", async () => {
    const s = (await sample("nano-id-generator", { size: 21 })).join("");
    const freq = new Map<string, number>();
    for (const c of s) freq.set(c, (freq.get(c) ?? 0) + 1);
    expect(freq.size).toBe(64);
    const avg = s.length / 64;
    for (const n of freq.values()) expect(Math.abs(n - avg) / avg).toBeLessThan(0.08);
  });

  it("PINs: 10,000 four-digit PINs, each digit in each place about 10% of the time", async () => {
    const s = await sample("pin-generator");
    for (let pos = 0; pos < 4; pos++)
      for (let d = 0; d < 10; d++) {
        const share = s.filter((p) => p[pos] === String(d)).length / s.length;
        expect(share).toBeGreaterThan(0.08);
        expect(share).toBeLessThan(0.12);
      }
  });

  it("passphrases: 10,000 six-word phrases never repeat", async () => {
    const s: string[] = [];
    while (s.length < 10_000) s.push(...(await run("passphrase-generator", { count: 20, sep: " " })).split("\n"));
    expect(new Set(s).size).toBe(s.length);
    expect(s.every((p) => p.split(" ").length === 6)).toBe(true);
  });

  it("ULIDs made in the same millisecond keep their order", () => {
    const ids = ulids(10_000, 1_700_000_000_000);
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("RFC 6238 TOTP test vectors", () => {
  const s1 = utf8("12345678901234567890");
  const s256 = utf8("12345678901234567890123456789012");
  const s512 = utf8("1234567890123456789012345678901234567890123456789012345678901234");
  it.each([
    [59, "94287082", "46119246", "90693936"],
    [1111111109, "07081804", "68084774", "25091201"],
    [1111111111, "14050471", "67062674", "99943326"],
    [1234567890, "89005924", "91819424", "93441116"],
    [2000000000, "69279037", "90698825", "38618901"],
    [20000000000, "65353130", "77737706", "47863826"],
  ])("T=%i", async (t, sha1, sha256, sha512) => {
    expect(await totp(s1, t, 8, 30, "sha1")).toBe(sha1);
    expect(await totp(s256, t, 8, 30, "sha256")).toBe(sha256);
    expect(await totp(s512, t, 8, 30, "sha512")).toBe(sha512);
  });
});

describe("generated keys open in other tools", () => {
  const blocks = (s: string) => s.match(/-----BEGIN [^-]+-----[\s\S]+?-----END [^-]+-----/g)!;

  it.each(["p256", "p384", "ed25519", "x25519", "rsa"])(
    "key pair %s: Node reads both halves and they match",
    async (alg) => {
      const [pub, priv] = blocks(await run("key-pair-generator", { alg }));
      const fromPriv = createPublicKey(createPrivateKey(priv!))
        .export({ type: "spki", format: "pem" })
        .toString()
        .trim();
      expect(fromPriv).toBe(pub);
    },
  );

  it.each(["pkcs8", "pkcs1"])("RSA %s: Node reads both halves and they match", async (format) => {
    const [pub, priv] = blocks(await run("rsa-key-generator", { format }));
    const type = format === "pkcs1" ? "pkcs1" : "spki";
    expect(createPublicKey(createPrivateKey(priv!)).export({ type, format: "pem" }).toString().trim()).toBe(pub);
  });

  let keygen = true;
  try {
    execFileSync("ssh-keygen", ["-?"], { stdio: "ignore" });
  } catch (e) {
    keygen = (e as { status?: number }).status !== undefined; // runs, but prints usage with a non-zero code
  }
  it.skipIf(!keygen).each(["ed25519", "rsa"] as const)(
    "SSH %s: ssh-keygen derives the same public key and fingerprint",
    async (t) => {
      const k = await sshKey(t, "test@toolkit", 3072);
      const dir = mkdtempSync(join(tmpdir(), "utk-ssh-"));
      try {
        const file = join(dir, "id");
        writeFileSync(file, k.privatePem + "\n");
        chmodSync(file, 0o600);
        expect(execFileSync("ssh-keygen", ["-y", "-f", file], { encoding: "utf8" }).trim()).toBe(k.publicLine);
        writeFileSync(file + ".pub", k.publicLine + "\n");
        expect(execFileSync("ssh-keygen", ["-l", "-f", file + ".pub"], { encoding: "utf8" })).toContain(k.fingerprint);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
    30_000,
  );
});
