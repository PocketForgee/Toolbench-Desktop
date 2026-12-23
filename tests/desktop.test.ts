// The Windows side's own logic: file types without MIME, the wording, the hotkey, and files handed to a tool.
import { readFileSync } from "node:fs";
import { globSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { offerFiles, pickFiles, typed } from "../src/core/files";
import { extsOf, mimeOf } from "../src/core/mime";
import { pcWords } from "../src/core/pcwords";
import { percent } from "../src/core/taskbar";
import { runJob } from "../src/core/jobs";
import { atStake, type Kind } from "../src/core/unsaved";
import { hotkeyOf, zoomStep } from "../src/shell/desktop";
import { atempo, audioJob, h264, soundOnly, videoJob } from "../src/tools/_lib/media";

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
  it("leaves copy, paste and Alt+F4 to the other programs", () => {
    expect(k("KeyC", { ctrlKey: true })).toBeNull();
    expect(k("F4", { altKey: true })).toBeNull();
    expect(k("F8", { ctrlKey: true })).toBe("Ctrl+F8");
  });
});

describe("unsaved work", () => {
  const of = (...k: Kind[]) => new Map(k.map((x, i) => [String(i), x]));
  it("asks before leaving only for what the screen would lose", () => {
    expect(atStake(of("work", "result"), true)).toBeNull();
    expect(atStake(of("result", "edit"), true)).toBe("edit");
  });
  it("asks before closing for anything, running work first", () => {
    expect(atStake(of(), false)).toBeNull();
    expect(atStake(of("result"), false)).toBe("result");
    expect(atStake(of("edit", "work"), false)).toBe("work");
  });
});

describe("a cancelled job", () => {
  it("never starts, also when Cancel came before it", async () => {
    vi.stubGlobal("window", { __TAURI_INTERNALS__: { invoke: () => Promise.reject(new Error("asked Rust")) } });
    vi.stubGlobal("isTauri", true);
    const job = runJob("media", { files: [] }, {}, AbortSignal.abort());
    await expect(job).rejects.toMatchObject({ name: "AbortError" });
    vi.unstubAllGlobals();
  });
});

describe("page size and the taskbar", () => {
  it("steps through the sizes and stops at both ends", () => {
    expect([zoomStep(1, true), zoomStep(1, false)]).toEqual([1.1, 0.9]);
    expect([zoomStep(2, true), zoomStep(0.5, false)]).toEqual([2, 0.5]);
  });
  it("shows the average of what runs, and nothing when nothing does", () => {
    expect(percent(new Map())).toBeNull();
    expect(
      percent(
        new Map([
          ["a", 0.5],
          ["b", 1],
        ]),
      ),
    ).toBe(75);
  });
});

describe("files side by side", () => {
  const f = { name: "a.mp3", size: 1, mime: "" };
  it("runs only jobs that touch sound together", () => {
    expect(soundOnly([audioJob(f, "same", "x", atempo(2))])).toBe(true);
    expect(soundOnly([videoJob({ kbps: 900, out: "x.mp4" })])).toBe(false);
    expect(soundOnly([{ args: ["-i", "{in}", "-vf", "fps=1", "{out}"], out: "x.gif" }])).toBe(false);
  });
  it("asks the phone for its own encoder and nothing of Windows", () => {
    expect(h264(900)).not.toHaveProperty("alt");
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
