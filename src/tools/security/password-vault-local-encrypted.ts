import type { ToolDef } from "../../core/types";

// A studio: src/studios/vault/Vault.tsx; storage and crypto in crates/engine/src/vault.rs.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "password-vault-local-encrypted",
  name: "Password Vault (local, encrypted)",
  category: "Security",
  template: "studio",
  studio: () => import("../../studios/vault/Vault"),
  keywords: [
    "password manager",
    "password vault",
    "save passwords",
    "encrypted passwords",
    "offline password manager",
    "password safe",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Keep your passwords in one file on this device, encrypted with a master password (Argon2id and AES-256-GCM). Nothing is uploaded. It locks itself after 2 minutes, copied passwords clear from the clipboard after 30 seconds, and it flags passwords you've used twice.",
  run: async () => null,
  examples: [
    { name: "a saved password unlocks with the master password", input: null },
    { name: "edge: locks after 2 minutes idle", input: null },
    { name: "invalid: a wrong master password opens nothing", input: null },
  ],
};
export default def;
