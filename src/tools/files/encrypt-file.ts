import { runJob } from "../../core/jobs";
import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";

type Opt = { password: string; again: string };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "encrypt-file",
  name: "Encrypt File",
  category: "Files",
  template: "file",
  keywords: ["encrypt", "password protect file", "lock file", "aes", "secure file", "private file"],
  io: { in: "file[]", out: "file[]" },
  platforms: ["windows", "android"],
  about:
    "Locks any file with a password: AES-256-GCM with a key stretched by Argon2id, so guessing is slow and any change to the file is caught. Makes name.utkenc; open it again with Decrypt File. A forgotten password can't be recovered.",
  file: {
    accept: [],
    exts: [],
    reject: "",
    noun: ["file", "files"],
    verb: ["Encrypting", "Encrypt"],
    hint: "Any files, any size.",
    hand: "locked on this phone",
  },
  options: {
    defaults: { password: "", again: "" },
    fields: [
      { key: "password", label: "Password", type: "text", secret: true, hint: "12+ characters. It can't be reset." },
      { key: "again", label: "Password again", type: "text", secret: true },
    ],
  },
  run(input, o, ctx) {
    const password = typeof o?.password === "string" ? o.password : "";
    if (!password) return Promise.reject(new ToolError("Enter a password."));
    if (password !== o.again) return Promise.reject(new ToolError("The two passwords are different."));
    if (password.length < 8) return Promise.reject(new ToolError("Use at least 8 characters; 12 or more is better."));
    return runJob("encrypt-file", input, { password }, ctx.signal);
  },
  examples: [
    {
      name: "files of 0 B, 5 B, 1 MiB and 1 MiB + 3 B lock and unlock the same (engine test encrypt_round_trip_and_tamper)",
      input: { files: [] },
    },
    { name: "edge: a dropped last chunk or one flipped bit is caught (engine test)", input: { files: [] } },
    {
      name: "invalid: passwords that differ",
      input: { files: [] },
      opts: { password: "abcdefgh1", again: "abcdefgh2" },
      error: "different",
    },
  ],
};
export default def;
