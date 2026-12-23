// "Open with" sheet for a file picked on Home or shared from another app (07-android/app.html KINDS).
import { useNavigate } from "@tanstack/react-router";
import { create } from "zustand";
import { byId } from "../core/catalog";
import { pickFiles, type PickedFile } from "../core/files";
import { fmtBytes } from "../core/format";
import { useHandoff } from "../core/pipeline";
import { isBuilt } from "../core/registry";
import { CAT_ICON, type IconName } from "../design/icons";
import { Icon } from "../design/Icon";
import { BottomSheet, Button, List, ListRow } from "../ui/kit";

const KINDS: { k: string; ext: string; ic: IconName; d: string; tools: string }[] = [
  {
    k: "Image",
    ext: "jpg jpeg png webp gif bmp heic heif avif tif tiff",
    ic: "image",
    d: "blue",
    tools: "image-compressor images-to-pdf image-resizer image-converter image-cropper exif-remover zip-creator",
  },
  {
    k: "PDF",
    ext: "pdf",
    ic: "pdf",
    d: "peach",
    tools: "compress-pdf merge-pdf split-pdf sign-pdf pdf-to-jpg pdf-to-word zip-creator",
  },
  {
    k: "Spreadsheet",
    ext: "csv tsv xlsx xls",
    ic: "data",
    d: "sage",
    tools: "csv-studio csv-cleaner csv-to-json excel-viewer excel-to-csv csv-charts",
  },
  { k: "JSON", ext: "json", ic: "code", d: "lavender", tools: "json-formatter json-to-csv json-to-typescript" },
  {
    k: "Archive",
    ext: "zip rar 7z tar gz tgz",
    ic: "zip",
    d: "amber",
    tools: "zip-extractor rar-extractor 7z-extractor tar-gz-extractor",
  },
  {
    k: "Text",
    ext: "txt md markdown",
    ic: "text",
    d: "rose",
    tools: "word-counter case-converter markdown-editor text-to-pdf",
  },
  {
    k: "Audio",
    ext: "mp3 wav m4a flac ogg aac opus",
    ic: "media",
    d: "lavender",
    tools: "audio-trimmer audio-converter-mp3-m4a-ogg-flac normalize-audio change-audio-volume",
  },
  {
    k: "Video",
    ext: "mp4 mov webm mkv avi m4v",
    ic: "media",
    d: "peach",
    tools: "compress-video trim-video video-to-mp3 video-to-gif",
  },
];
export const kindOf = (name: string) => {
  const e = (name.split(".").pop() ?? "").toLowerCase();
  return KINDS.find((k) => k.ext.split(" ").includes(e)) ?? null;
};

/** `folders`: on Windows a folder can come instead of files, or stand for the files in it. */
export const useOpenWith = create<{ files: PickedFile[] | null; folders?: string[] }>(() => ({ files: null }));
export const openWith = (files: PickedFile[]) => files.length && useOpenWith.setState({ files });
export const pickAndOpen = async () => openWith(await pickFiles([], true));

export function OpenWithSheet() {
  const files = useOpenWith((s) => s.files);
  const navigate = useNavigate();
  const close = () => useOpenWith.setState({ files: null });
  const f = files?.[0];
  const k = f ? kindOf(f.name) : null;
  const extra = (files?.length ?? 1) - 1;
  // Built tools first: they open; the rest show as "not built yet" until their phase.
  const ids = k
    ? k.tools
        .split(" ")
        .filter((id) => byId.has(id))
        .sort((a, b) => +isBuilt(b) - +isBuilt(a))
    : [];
  const head = f && (
    <div className="row" style={{ padding: "4px 20px 12px" }}>
      <span
        className="thumb err"
        style={
          k
            ? { background: `var(--p-${k.d})`, color: "var(--on-pastel)", border: "1.5px solid var(--outline)" }
            : undefined
        }
      >
        <Icon name={k ? k.ic : "alert"} size={22} />
      </span>
      <span className="tx">
        <span className="t">{f.name}</span>
        <span className="s num">
          {fmtBytes(f.size)}
          {k ? ` · ${k.k}` : ""}
          {extra > 0 ? ` · ${extra} more` : ""}
        </span>
      </span>
    </div>
  );
  return (
    <BottomSheet open={!!files} onClose={close} title={k || !f ? "Open with" : "No tool opens this file yet"}>
      {head}
      {f && !k && (
        <>
          <p className="sub">Try an image, PDF, spreadsheet, JSON, text, audio, video or archive file.</p>
          <div style={{ padding: "8px 20px 0", display: "flex" }}>
            <Button grow onClick={close}>
              Close
            </Button>
          </div>
        </>
      )}
      {k && (
        <div style={{ borderTop: "1px solid var(--line)" }}>
          <List>
            {ids.map((id) => (
              <li key={id}>
                <ListRow
                  icon={CAT_ICON[byId.get(id)!.category] ?? "file"}
                  title={byId.get(id)!.name}
                  sub={isBuilt(id) ? undefined : "Not built yet"}
                  chev
                  onClick={() => {
                    close();
                    useHandoff.setState({ pending: { to: id, io: "file[]", value: files } });
                    navigate({ to: "/tool/$id", params: { id } });
                  }}
                />
              </li>
            ))}
          </List>
        </div>
      )}
    </BottomSheet>
  );
}
