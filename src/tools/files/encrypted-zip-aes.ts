import { dayOf } from "../../core/format";
import { runJob } from "../../core/jobs";
import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";

type Opt = { password: string };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "encrypted-zip-aes",
  name: "Encrypted ZIP (AES)",
  category: "Files",
  template: "file",
  keywords: ["password zip", "encrypt zip", "aes zip", "lock files", "protected zip", "secure zip"],
  io: { in: "file[]", out: "archive" },
  platforms: ["windows", "android"],
  about:
    "Packs files into a .zip locked with AES-256 and your password. 7-Zip, WinRAR and most phone file apps open it; Windows' built-in ZIP opener can't read AES, so tell the receiver to use one of those. File names inside stay visible.",
  file: {
    accept: [],
    exts: [],
    reject: "",
    noun: ["file", "files"],
    verb: ["Locking", "Make locked ZIP"],
    hint: "Any files. Pick as many as you like.",
    hand: "locked on this phone",
    many: true,
  },
  options: {
    defaults: { password: "" },
    fields: [
      {
        key: "password",
        label: "Password",
        type: "text",
        secret: true,
        hint: "12+ characters. Send it separately from the ZIP.",
      },
    ],
  },
  run(input, o, ctx) {
    const password = typeof o?.password === "string" ? o.password : "";
    if (!password) return Promise.reject(new ToolError("Enter a password."));
    if (password.length < 8) return Promise.reject(new ToolError("Use at least 8 characters; 12 or more is better."));
    return runJob("zip-creator", input, { name: `Locked ${dayOf(new Date())}`, password }, ctx.signal);
  },
  examples: [
    {
      name: "files lock with AES-256 and open with the password (engine test zip_with_folders_and_aes_password)",
      input: { files: [] },
    },
    { name: "edge: the wrong password is refused (engine test)", input: { files: [] } },
    { name: "invalid: no password", input: { files: [] }, opts: { password: "" }, error: "Enter a password" },
  ],
};
export default def;
