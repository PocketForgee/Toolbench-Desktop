import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import {
  AUDIO_EXTS,
  IMAGE_EXTS,
  cacheFile,
  checked,
  done,
  ffmetadata,
  media,
  probeAll,
  videoStream,
} from "../_lib/media";

type Opt = {
  title: string;
  artist: string;
  album: string;
  album_artist: string;
  date: string;
  genre: string;
  track: string;
  art: "keep" | "remove";
};

const KEYS = ["title", "artist", "album", "album_artist", "date", "genre", "track"] as const;
const CAN_ART = ["mp3", "m4a", "flac"];

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "id3-tag-and-album-art-editor",
  name: "ID3 Tag & Album Art Editor",
  category: "Media",
  template: "file",
  keywords: ["edit mp3 tags", "id3 editor", "album art", "change song title", "music metadata", "add cover"],
  io: { in: "audio", out: "audio" },
  platforms: ["windows", "android"],
  about:
    "Fix a song's title, artist, album, year, genre and track number, and add or replace its cover picture. Fields you leave empty keep what's there. The sound itself is copied untouched.",
  file: {
    accept: ["audio/*", "image/*"],
    exts: [...AUDIO_EXTS, ...IMAGE_EXTS],
    reject: "Pick a song (MP3, M4A, FLAC, OGG) and, if you like, a cover picture.",
    noun: ["file", "files"],
    verb: ["Saving tags", "Save tags"],
    hint: "A song, then optionally a cover picture.",
    hand: "done on this phone, nothing uploaded",
    many: true,
    ordered: true,
  },
  options: {
    defaults: { title: "", artist: "", album: "", album_artist: "", date: "", genre: "", track: "", art: "keep" },
    fields: [
      { key: "title", label: "Title", type: "text" },
      { key: "artist", label: "Artist", type: "text" },
      { key: "album", label: "Album", type: "text" },
      { key: "album_artist", label: "Album artist", type: "text" },
      { key: "date", label: "Year", type: "text", placeholder: "2024" },
      { key: "genre", label: "Genre", type: "text" },
      { key: "track", label: "Track number", type: "text", placeholder: "3/12" },
      {
        key: "art",
        label: "Old cover",
        type: "segmented",
        choices: [
          ["keep", "Keep (unless I add one)"],
          ["remove", "Remove"],
        ],
      },
    ],
  },
  async run(input, o, ctx) {
    const song = input.files[0];
    if (!song || input.files.length > 2)
      throw new ToolError("Pick one song and, optionally, one cover picture after it.");
    const ext = song.name.split(".").pop()?.toLowerCase() ?? "";
    if (IMAGE_EXTS.includes(ext)) throw new ToolError("Pick the song first, then the picture.");
    const cover = input.files[1];
    if (cover && !CAN_ART.includes(ext)) throw new ToolError("Covers can be added to MP3, M4A and FLAC files only.");
    const [p] = await probeAll([song], ctx.signal);
    if (p!.probe.error) throw new ToolError(p!.probe.error);
    const tags: Record<string, string> = { ...(p!.probe.format?.tags ?? {}) };
    for (const k of KEYS) {
      const v = String(o[k] ?? "").trim();
      if (v) tags[k] = v;
    }
    const meta = await cacheFile("tags.txt", new TextEncoder().encode(ffmetadata(tags)), "text/plain");
    const files = cover ? [song, cover, meta] : [song, meta];
    const m = files.length - 1;
    const oldArt = !!videoStream(p!.probe) || p!.probe.streams?.some((s) => s.disposition?.attached_pic);
    const pic = cover
      ? ["-map", "1:v:0", "-c:v", "mjpeg", "-vf", "scale='min(1000,iw)':-2", "-disposition:v:0", "attached_pic"]
      : o.art === "keep" && oldArt && CAN_ART.includes(ext)
        ? ["-map", "0:v?", "-c:v", "copy"]
        : [];
    const args = [
      "-i",
      "{in0}",
      ...(cover ? ["-i", "{in1}"] : []),
      "-f",
      "ffmetadata",
      "-i",
      `{in${m}}`,
      "-map",
      "0:a",
      ...pic,
      "-c:a",
      "copy",
      "-map_metadata",
      String(m),
      ...(ext === "mp3" ? ["-id3v2_version", "3", "-write_id3v1", "1"] : []),
      "{out}",
    ];
    return done(await media({ files, onFile: input.onFile }, { args, out: `{stem}.${ext}`, each: false }, ctx.signal));
  },
  examples: checked(
    "a new title and artist on an MP3",
    "a cover is added as album art",
    "a cover on an OGG is refused",
  ),
};
export default def;
