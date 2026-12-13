import { runJob } from "../../core/jobs";
import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";

type Opt = { password: string };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "decrypt-file",
  name: "Decrypt File",
  category: "Files",
  template: "file",
  keywords: ["decrypt", "unlock file", "open encrypted file", "utkenc", "password file"],
  io: { in: "file[]", out: "file[]" },
  platforms: ["windows", "android"],
  about:
    "Opens .utkenc files made by Encrypt File with their password and gives back the original. A wrong password, or a file changed since it was locked, is refused rather than giving garbage.",
  file: {
    accept: [],
    exts: ["utkenc"],
    reject: "Not a locked file. Pick a .utkenc made by Encrypt File.",
    noun: ["file", "files"],
    verb: ["Decrypting", "Decrypt"],
    hint: ".utkenc files from Encrypt File.",
    hand: "unlocked on this phone",
  },
  options: {
    defaults: { password: "" },
    fields: [{ key: "password", label: "Password", type: "text", secret: true }],
  },
  run(input, o, ctx) {
    const password = typeof o?.password === "string" ? o.password : "";
    if (!password) return Promise.reject(new ToolError("Enter the password."));
    return runJob("decrypt-file", input, { password }, ctx.signal);
  },
  examples: [
    { name: "a locked file opens with its password (engine test encrypt_round_trip_and_tamper)", input: { files: [] } },
    { name: "edge: a file that isn't .utkenc is named as such (engine test)", input: { files: [] } },
    { name: "invalid: no password", input: { files: [] }, opts: { password: "" }, error: "Enter the password" },
  ],
};
export default def;
