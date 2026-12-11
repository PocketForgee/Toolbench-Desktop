import type { ToolDef } from "../../core/types";
import { sshKey } from "../_lib/keys";

type Opt = { type: "ed25519" | "rsa3072" | "rsa4096"; comment: string };

const def: ToolDef<null, string, Opt> = {
  id: "ssh-key-generator",
  name: "SSH Key Generator",
  category: "Developer",
  template: "generator",
  keywords: ["ssh key", "ssh-keygen", "ed25519", "id_rsa", "authorized_keys", "github ssh", "openssh"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "An SSH key pair in OpenSSH format, made on this device. Put the public line in authorized_keys or GitHub; keep the private key secret.",
  options: {
    defaults: { type: "ed25519", comment: "" },
    fields: [
      {
        key: "type",
        label: "Type",
        type: "segmented",
        choices: [
          ["ed25519", "Ed25519"],
          ["rsa3072", "RSA 3072"],
          ["rsa4096", "RSA 4096"],
        ],
      },
      {
        key: "comment",
        label: "Comment",
        type: "text",
        placeholder: "you@laptop",
        hint: "Shown at the end of the public key",
      },
    ],
  },
  async run(_, o) {
    const comment =
      typeof o.comment === "string"
        ? o.comment
            .replace(/[\r\n]/g, " ")
            .trim()
            .slice(0, 100)
        : "";
    const t = o.type === "rsa3072" || o.type === "rsa4096" ? "rsa" : "ed25519";
    const k = await sshKey(t, comment, o.type === "rsa3072" ? 3072 : 4096);
    const file = t === "rsa" ? "id_rsa" : "id_ed25519";
    return `Public key (${file}.pub)\n${k.publicLine}\n\nFingerprint\n${k.fingerprint}\n\nPrivate key (${file})\n${k.privatePem}\n`;
  },
  examples: [
    {
      name: "Ed25519",
      input: null,
      opts: { comment: "me@laptop" },
      expect: (s) =>
        /\nssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI[A-Za-z0-9+/]{43} me@laptop\n/.test(s) &&
        /SHA256:[A-Za-z0-9+/]{43}\n/.test(s) &&
        s.includes("-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQ"),
    },
    {
      name: "edge: RSA 3072",
      input: null,
      opts: { type: "rsa3072" },
      expect: (s) => /\nssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABgQ[A-Za-z0-9+/=]+\n/.test(s),
    },
    {
      name: "edge: a comment can't break the line",
      input: null,
      opts: { comment: "a\nb" },
      expect: (s) => / a b\n\nFingerprint/.test(s),
    },
  ],
};
export default def;
