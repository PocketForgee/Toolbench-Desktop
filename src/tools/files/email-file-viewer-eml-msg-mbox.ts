import { runJob } from "../../core/jobs";
import type { FileJob, FileResult, ToolDef } from "../../core/types";

const def: ToolDef<FileJob, FileResult> = {
  id: "email-file-viewer-eml-msg-mbox",
  name: "Email File Viewer (EML / MSG / MBOX)",
  category: "Files",
  template: "file",
  keywords: ["open msg file", "outlook msg viewer", "eml viewer", "mbox viewer", "email attachments", "email to pdf"],
  io: { in: "file[]", out: "file[]" },
  platforms: ["windows", "android"],
  about:
    "Opens saved emails that phones can't: Outlook .msg, .eml and whole .mbox mailboxes. Each becomes a PDF with the sender, recipients, date and the message with its pictures, and every attachment comes out as its own file to open or save.",
  file: {
    accept: ["message/rfc822", "application/vnd.ms-outlook", "application/mbox", "application/octet-stream"],
    exts: ["eml", "msg", "mbox", "mbx"],
    reject: "Not an email file. Pick an .eml, .msg or .mbox file.",
    noun: ["email", "emails"],
    verb: ["Opening", "Open"],
    hint: "Emails saved from Outlook, Gmail or Thunderbird (.msg, .eml, .mbox).",
    hand: "opened on this phone",
  },
  run(input, _o, ctx) {
    return runJob("formats", input, { op: "mail" }, ctx.signal);
  },
  examples: [
    {
      name: "an .eml with a CSV attached gives a PDF and the CSV (engine test emails_open_with_their_attachments)",
      input: { files: [] },
    },
    { name: "edge: an .mbox with two emails gives one PDF of both (engine test)", input: { files: [] } },
    { name: "invalid: a binary file isn't an email (engine test)", input: { files: [] } },
  ],
};
export default def;
