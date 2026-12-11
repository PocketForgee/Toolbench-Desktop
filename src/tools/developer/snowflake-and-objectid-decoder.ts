import { ToolError, type Stat, type ToolDef } from "../../core/types";

type Opt = { kind: "auto" | "x" | "discord" | "custom"; epoch: number };

// Where each service starts counting, in Unix ms.
const EPOCH = { x: 1288834974657, discord: 1420070400000 };

const iso = (ms: number) => new Date(ms).toISOString().replace(".000Z", "Z");
const ago = (ms: number) => {
  const d = (Date.now() - ms) / 86_400_000;
  return d < 1 ? "today" : d < 2 ? "yesterday" : `${Math.floor(d).toLocaleString("en-US")} days ago`;
};

const def: ToolDef<string, Stat[], Opt> = {
  id: "snowflake-and-objectid-decoder",
  name: "Snowflake & ObjectId Decoder",
  category: "Developer",
  template: "text",
  keywords: [
    "snowflake id",
    "discord id timestamp",
    "tweet id date",
    "mongodb objectid",
    "objectid timestamp",
    "id to date",
  ],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about:
    "When an ID was made: X (Twitter) and Discord snowflakes and MongoDB ObjectIds carry their creation time. Also shows the worker, process and sequence parts.",
  options: {
    defaults: { kind: "auto", epoch: 0 },
    fields: [
      {
        key: "kind",
        label: "Snowflake from",
        type: "segmented",
        choices: [
          ["auto", "Guess"],
          ["x", "X / Twitter"],
          ["discord", "Discord"],
          ["custom", "Other"],
        ],
      },
      { key: "epoch", label: "Epoch (Unix ms)", type: "number", min: 0, when: (o) => o.kind === "custom" },
    ],
  },
  async run(text, o) {
    const s = text.trim();
    if (!s) return [];
    if (/^[0-9a-f]{24}$/i.test(s)) {
      const secs = parseInt(s.slice(0, 8), 16);
      return [
        { label: "Type", value: "MongoDB ObjectId" },
        { label: "Created (UTC)", value: iso(secs * 1000) },
        { label: "Age", value: ago(secs * 1000) },
        { label: "Random part", value: s.slice(8, 18).toLowerCase() },
        { label: "Counter", value: String(parseInt(s.slice(18), 16)) },
      ];
    }
    if (!/^\d{1,20}$/.test(s)) throw new ToolError("Paste a numeric snowflake ID or a 24-character hex ObjectId.");
    const id = BigInt(s);
    if (id >= 1n << 64n) throw new ToolError("A snowflake fits in 64 bits; this number is too big.");
    const ms = Number(id >> 22n);
    // Discord ids are bigger for the same moment, since their epoch is later; guess by which gives a plausible date.
    const kind =
      o.kind === "x" || o.kind === "discord" || o.kind === "custom"
        ? o.kind
        : ms + EPOCH.x > Date.now() + 86_400_000
          ? "discord"
          : "x";
    const epoch = kind === "custom" ? (Number.isFinite(o.epoch) && o.epoch >= 0 ? o.epoch : 0) : EPOCH[kind];
    const at = ms + epoch;
    return [
      {
        label: "Type",
        value: kind === "x" ? "X / Twitter snowflake" : kind === "discord" ? "Discord snowflake" : "Snowflake",
      },
      {
        label: "Created (UTC)",
        value: Number.isFinite(at) && at < 8.64e15 ? new Date(at).toISOString() : "out of range",
      },
      { label: "Age", value: Number.isFinite(at) && at < 8.64e15 ? ago(at) : "—" },
      { label: kind === "discord" ? "Worker" : "Datacenter", value: String(Number((id >> 17n) & 31n)) },
      { label: kind === "discord" ? "Process" : "Worker", value: String(Number((id >> 12n) & 31n)) },
      { label: "Sequence", value: String(Number(id & 4095n)) },
    ];
  },
  examples: [
    {
      name: "a tweet ID",
      input: "1445078208190291968",
      opts: { kind: "x" },
      expect: (o) => o[1]!.value === "2021-10-04T17:27:47.744Z",
    },
    {
      name: "edge: a Discord ID",
      input: "175928847299117063",
      opts: { kind: "discord" },
      expect: (o) => o[1]!.value === "2016-04-30T11:18:25.796Z" && o[3]!.value === "1" && o[5]!.value === "7",
    },
    {
      name: "edge: an ObjectId",
      input: "507f1f77bcf86cd799439011",
      expect: (o) => o[1]!.value === "2012-10-17T21:13:27Z" && o[4]!.value === "4427793",
    },
    { name: "invalid: letters", input: "abc", error: "snowflake ID" },
  ],
};
export default def;
