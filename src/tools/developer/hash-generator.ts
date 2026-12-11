import type { Stat, ToolDef } from "../../core/types";
import { base64Encode, hexEncode, utf8 } from "../_lib/codec";
import { ALGOS, crc32, hasher } from "../_lib/hash";

type Opt = { format: "hex" | "HEX" | "base64" };

const def: ToolDef<string, Stat[], Opt> = {
  id: "hash-generator",
  name: "Hash Generator",
  category: "Developer",
  template: "text",
  keywords: ["hash", "md5", "sha1", "sha256", "sha512", "sha3", "blake3", "crc32", "checksum", "digest"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about: "MD5, SHA-1, SHA-2, SHA-3, BLAKE3 and CRC-32 of your text (as UTF-8), all at once. Tap one to copy it.",
  options: {
    defaults: { format: "hex" },
    fields: [
      {
        key: "format",
        label: "Show as",
        type: "segmented",
        choices: [
          ["hex", "hex"],
          ["HEX", "HEX"],
          ["base64", "Base64"],
        ],
      },
    ],
  },
  async run(text, o) {
    const bytes = utf8(text);
    const show = (b: Uint8Array) => (o.format === "base64" ? base64Encode(b) : hexEncode(b, "", o.format === "HEX"));
    const rows: Stat[] = [];
    for (const [a, label] of ALGOS) rows.push({ label, value: show((await hasher(a))(bytes)) });
    const crc = crc32(bytes);
    rows.push({
      label: "CRC-32",
      value: show(Uint8Array.of(crc >>> 24, (crc >>> 16) & 255, (crc >>> 8) & 255, crc & 255)),
    });
    return rows;
  },
  examples: [
    {
      name: "abc (FIPS test vectors)",
      input: "abc",
      expect: (o) =>
        o[0]!.value === "900150983cd24fb0d6963f7d28e17f72" &&
        o[1]!.value === "a9993e364706816aba3e25717850c26c9cd0d89d" &&
        o[2]!.value === "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" &&
        o[5]!.value === "3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532" &&
        o[7]!.value === "6437b3ac38465133ffb63b75273a8db548c558465d79db03fd359c6cd5bd9d85" &&
        o[8]!.value === "352441c2",
    },
    {
      name: "edge: empty text has hashes too",
      input: "",
      expect: (o) => o[0]!.value === "d41d8cd98f00b204e9800998ecf8427e" && o[8]!.value === "00000000",
    },
    {
      name: "edge: Base64 SHA-256 of emoji",
      input: "😀",
      opts: { format: "base64" },
      expect: (o) => o[2]!.value === "8EQ6NCxe9UeDoRG1G6Vsk45HTDIyTZDDpgycjjo34tk=",
    },
  ],
};
export default def;
