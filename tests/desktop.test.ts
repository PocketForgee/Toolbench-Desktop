// The Windows side's own logic: file types without MIME, the wording, the hotkey, and files handed to a tool.
import { readFileSync } from "node:fs";
import { globSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { offerFiles, pickFiles, typed } from "../src/core/files";
import { extsOf, mimeOf } from "../src/core/mime";
import { pcWords } from "../src/core/pcwords";
import { hotkeyOf } from "../src/shell/desktop";

describe("file types", () => {
  it("names a type from the extension", () => {
    expect(mimeOf("Holiday.JPG")).toBe("image/jpeg");
    expect(mimeOf("noext")).toBe("application/octet-stream");
    expect(typed([{ uri: "C:\\a.pdf", name: "a.pdf", size: 3 }])[0]!.mime).toBe("application/pdf");
  });
  it("turns a picker's MIME list into extensions, or any file when one is unknown", () => {
    expect(extsOf(["image/*"])).toContain("heic");
    expect(extsOf(["application/pdf"])).toEqual(["pdf"]);
    expect(extsOf(["application/json", "application/octet-stream"])).toEqual([]);
    expect(extsOf([])).toEqual([]);
  });
});

describe("offered files", () => {
  it("answer the next picker once", async () => {
    const f = typed([
      { uri: "a", name: "a.png", size: 1 },
      { uri: "b", name: "b.png", size: 1 },
    ]);
    offerFiles(f);
    expect(await pickFiles(["image/*"], false)).toEqual([f[0]]);
  });
});

describe("the hotkey", () => {
  const k = (code: string, m: Partial<KeyboardEvent> = {}) =>
    hotkeyOf({ ctrlKey: false, altKey: false, shiftKey: false, code, ...m });
  it("needs Ctrl or Alt and a plain key", () => {
    expect(k("KeyT", { ctrlKey: true, altKey: true })).toBe("Ctrl+Alt+T");
    expect(k("F9", { altKey: true, shiftKey: true })).toBe("Alt+Shift+F9");
    expect(k("KeyT", { shiftKey: true })).toBeNull();
    expect(k("ControlLeft", { ctrlKey: true })).toBeNull();
  });
});

describe("Windows wording", () => {
  it("rewrites what is about the device, and nothing about phones as a subject", () => {
    expect(pcWords("compressed on this phone")).toBe("compressed on this PC");
    expect(pcWords("Tap to copy")).toBe("Click to copy");
    for (const s of ["Phone Mockup", "tap tempo", "phone", "a phone photo", "over the phone", "scan with their phone"])
      expect(pcWords(s)).toBe(s);
  });
  it("leaves no 'this phone' in any screen's text", () => {
    const left = globSync("src/**/*.{ts,tsx,json}").filter((f) =>
      /\bthis phone\b/i.test(pcWords(readFileSync(f, "utf8"))),
    );
    // MediaCodec's message is Android's own branch.
    expect(left).toEqual([]);
  });
});
