import { runJob } from "../../core/jobs";
import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { open, seal } from "../_lib/seal";

type Opt = { mode: "hide" | "reveal"; message: string; password: string };

// The work is Rust (crates/engine/src/stego.rs); the password lock is AES-256-GCM from _lib/seal.ts.
const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "steganography-hide-text-in-image",
  name: "Steganography (hide text in image)",
  category: "Security",
  template: "file",
  keywords: [
    "steganography",
    "hide message in picture",
    "secret message image",
    "hidden text",
    "lsb",
    "reveal hidden message",
  ],
  io: { in: "image[]", out: "image[]" },
  platforms: ["windows", "android"],
  about:
    "Hides a message inside a picture's pixels, invisible to the eye, with an optional password, and reads it back. Send the PNG as a file: apps that re-compress photos (WhatsApp, Instagram) wipe the message.",
  file: {
    accept: ["image/jpeg", "image/png", "image/webp"],
    exts: ["jpg", "jpeg", "png", "webp"],
    reject: "Not a picture. Pick JPG, PNG or WebP.",
    noun: ["picture", "pictures"],
    verb: ["Working", "Use"],
    hint: "To hide: any photo. To read: the PNG with the message.",
    hand: "done on this phone",
    thumbs: true,
  },
  options: {
    defaults: { mode: "hide", message: "", password: "" },
    fields: [
      {
        key: "mode",
        label: "Do",
        type: "segmented",
        choices: [
          ["hide", "Hide a message"],
          ["reveal", "Read a message"],
        ],
      },
      { key: "message", label: "Message", type: "text", multiline: true, when: (o) => o.mode !== "reveal" },
      { key: "password", label: "Password (optional)", type: "text", hint: "Without it the message can't be read" },
    ],
  },
  async run(input, o, ctx) {
    const password = typeof o.password === "string" ? o.password : "";
    if (o.mode === "reveal") {
      if (input.files.length > 1) throw new ToolError("Pick one picture to read.");
      const r = await runJob("steganography", input, { mode: "reveal" }, ctx.signal);
      const text = r.text ?? "";
      if (!text.startsWith("UTK1.")) return r;
      if (!password) throw new ToolError("This message is locked. Type its password.");
      return { ...r, text: await open(text, password) };
    }
    const message = typeof o.message === "string" ? o.message : "";
    if (!message.trim()) throw new ToolError("Type the message to hide.");
    return runJob(
      "steganography",
      input,
      { mode: "hide", message: password ? await seal(message, password) : message },
      ctx.signal,
    );
  },
  examples: [
    {
      name: "a message hides and reads back; pixels change by at most 1 (engine test round_trip_and_capacity)",
      input: { files: [] },
    },
    { name: "edge: a message one byte over the picture's capacity is refused (engine test)", input: { files: [] } },
    { name: "invalid: a plain picture has no message (engine test a_plain_picture_has_nothing)", input: { files: [] } },
  ],
};
export default def;
