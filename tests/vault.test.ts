// Password Vault helpers: search, the generator, reading entries back, reused passwords.
import { describe, expect, it } from "vitest";
import { blank, generate, parseEntries, reused, search } from "../src/studios/vault/model";

describe("vault model", () => {
  it("generates passwords with every kind of character", () => {
    for (let i = 0; i < 200; i++) {
      const p = generate(12);
      expect(p).toHaveLength(12);
      expect(p).toMatch(/[a-z]/);
      expect(p).toMatch(/[A-Z]/);
      expect(p).toMatch(/[2-9]/);
      expect(p).toMatch(/[!@#$%^&*\-_=+?]/);
      expect(p).not.toMatch(/[lIO01]/);
    }
    expect(generate(3)).toHaveLength(8);
  });
  it("searches, flags reuse and drops malformed entries", () => {
    const a = { ...blank(1), title: "Mail", user: "asha@example.com", pass: "x1" };
    const b = { ...blank(2), title: "bank", url: "https://bank.example", pass: "x1" };
    const c = { ...blank(3), title: "Code", pass: "y2" };
    expect(search([c, a, b], "").map((e) => e.title)).toEqual(["bank", "Code", "Mail"]);
    expect(search([a, b, c], "asha mail").map((e) => e.title)).toEqual(["Mail"]);
    expect(reused([a, b, c])).toEqual(new Set([a.id, b.id]));
    const back = parseEntries(JSON.stringify([a, null, 5, { title: 7, pass: "z" }]));
    expect(back).toHaveLength(2);
    expect(back[0]).toEqual(a);
    expect(back[1]!.title).toBe("");
    expect(parseEntries("{}")).toEqual([]);
  });
});
