// Photo Editor: a non-destructive stack (turn, flip, crop to a shape, light, colour, a look), undo/redo, and export.
// The preview is drawn at screen size with the engine's own formulas (crates/engine/src/ops.rs Adjust, Gray, Sepia);
// Save runs the same steps on the full-size photo in Rust.
import { useEffect, useRef, useState } from "react";
import { readAll } from "../core/bytes";
import { byteFile, pickFiles, saveFiles, type PickedFile, savedIn } from "../core/files";
import { runJob } from "../core/jobs";
import { ActionBar } from "../shell/frame";
import { useOpener } from "../shell/opener";
import { useUnsaved } from "../shell/unsaved";
import { About, errorText, type AnyDef } from "../templates/common";
import { Button, Card, Chips, Section, Segmented, Slider } from "../ui/kit";
import { colour, editOps, START, type Edit } from "../tools/_lib/photoedit";

function preview(c: HTMLCanvasElement, bmp: ImageBitmap, e: Edit) {
  const turned = e.rotate % 180 !== 0;
  let [w, h] = turned ? [bmp.height, bmp.width] : [bmp.width, bmp.height];
  // The largest box of the chosen shape, centred (the engine's Ratio step).
  let [cx, cy, cw, ch] = [0, 0, w, h];
  const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(e.shape);
  if (m) {
    const r = Number(m[1]) / Number(m[2]);
    if (w / h > r) [cw, cx] = [h * r, (w - h * r) / 2];
    else [ch, cy] = [w / r, (h - w / r) / 2];
  }
  const k = Math.min(1, 1200 / Math.max(cw, ch));
  c.width = Math.max(1, Math.round(cw * k));
  c.height = Math.max(1, Math.round(ch * k));
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.save();
  g.scale(k, k);
  g.translate(-cx, -cy);
  g.translate(w / 2, h / 2);
  if (e.flip) g.scale(-1, 1);
  g.rotate((e.rotate * Math.PI) / 180);
  g.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
  g.restore();
  [w, h] = [c.width, c.height];
  const px = g.getImageData(0, 0, w, h);
  colour(px.data, e);
  g.putImageData(px, 0, 0);
}

export default function PhotoEditor({ def }: { def: AnyDef }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [file, setFile] = useState<{ f: PickedFile; bmp: ImageBitmap } | null>(null);
  const [hist, setHist] = useState<Edit[]>([START]);
  const [at, setAt] = useState(0);
  const [format, setFormat] = useState<"same" | "jpg" | "png" | "webp">("same");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const e = hist[at]!;

  useEffect(() => {
    if (file && canvas.current) preview(canvas.current, file.bmp, e);
  }, [file, e]);

  const lastSlider = useRef<string | null>(null);
  /** Each change is a new step; a slider drag keeps replacing its own step, so undo goes back a whole drag. */
  const set = (patch: Partial<Edit>, slider?: string) => {
    const next = { ...e, ...patch };
    if (slider && lastSlider.current === slider && at > 0 && at === hist.length - 1)
      setHist((h) => [...h.slice(0, at), next]);
    else {
      setHist((h) => [...h.slice(0, at + 1), next]);
      setAt(at + 1);
    }
    lastSlider.current = slider ?? null;
  };
  const { kept, free } = useUnsaved(e, at > 0);
  const open = async () => {
    setErr(null);
    const [f] = await pickFiles(["image/*"], false);
    if (!f || !(await free())) return;
    try {
      const bytes = await readAll(byteFile(f), 80 << 20, "photo");
      const bmp = await createImageBitmap(new Blob([bytes as BlobPart]), { imageOrientation: "from-image" }).catch(
        () => {
          throw new Error("That file isn't a photo this device can open.");
        },
      );
      file?.bmp.close();
      setFile({ f, bmp });
      setHist([START]);
      setAt(0);
    } catch (x) {
      setErr(errorText(x));
    }
  };
  useOpener(open);
  const save = async () => {
    if (!file) return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const r = await runJob(
        "image-ops",
        { files: [file.f] },
        { ops: editOps(e), format, quality: 92, suffix: "-edited" },
        new AbortController().signal,
      );
      if (r.errors.length) throw new Error(r.errors[0]![1]);
      const n = await saveFiles(r.outputs);
      if (n) kept();
      setMsg(n ? `Saved to ${savedIn()}. The original is unchanged.` : null);
    } catch (x) {
      setErr(errorText(x));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <main className="main screen">
        <About def={def} hide={!!file} />
        {file && (
          <>
            <Card>
              <canvas
                ref={canvas}
                role="img"
                aria-label="Preview of the edited photo"
                style={{ width: "100%", height: "auto", borderRadius: 8 }}
              />
            </Card>
            <div className="ws-side">
              <Section title="Shape">
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <Button onClick={() => set({ rotate: (e.rotate + 270) % 360 })}>Turn left</Button>
                  <Button onClick={() => set({ rotate: (e.rotate + 90) % 360 })}>Turn right</Button>
                  <Button onClick={() => set({ flip: !e.flip })}>Mirror</Button>
                </div>
                <Chips<string>
                  value={e.shape}
                  choices={[
                    ["", "Uncropped"],
                    ["1:1", "1:1"],
                    ["4:5", "4:5"],
                    ["3:2", "3:2"],
                    ["16:9", "16:9"],
                    ["9:16", "9:16"],
                  ]}
                  onChange={(shape) => set({ shape })}
                />
              </Section>
              <Section title="Light and colour">
                <Slider
                  label="Brightness"
                  min={-50}
                  max={50}
                  value={e.brightness}
                  onChange={(v) => set({ brightness: v }, "brightness")}
                />
                <Slider
                  label="Contrast"
                  min={-50}
                  max={50}
                  value={e.contrast}
                  onChange={(v) => set({ contrast: v }, "contrast")}
                />
                <Slider
                  label="Saturation"
                  min={-100}
                  max={100}
                  value={e.saturation}
                  onChange={(v) => set({ saturation: v }, "saturation")}
                />
                <Segmented<Edit["look"]>
                  label="Look"
                  value={e.look}
                  choices={[
                    ["none", "Colour"],
                    ["gray", "Black & white"],
                    ["sepia", "Sepia"],
                  ]}
                  onChange={(look) => set({ look })}
                />
                <Segmented<typeof format>
                  label="Save as"
                  value={format}
                  choices={[
                    ["same", "Same"],
                    ["jpg", "JPG"],
                    ["png", "PNG"],
                    ["webp", "WebP"],
                  ]}
                  onChange={setFormat}
                />
              </Section>
            </div>
          </>
        )}
        {msg && (
          <p className="what" role="status">
            {msg}
          </p>
        )}
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
      </main>
      <ActionBar>
        <Button onClick={() => void open()}>{file ? "Other photo" : "Pick a photo"}</Button>
        {file && (
          <>
            <Button
              disabled={at === 0}
              onClick={() => {
                lastSlider.current = null;
                setAt(at - 1);
              }}
            >
              Undo
            </Button>
            <Button disabled={at === hist.length - 1} onClick={() => setAt(at + 1)}>
              Redo
            </Button>
            <Button variant="primary" grow disabled={busy} onClick={() => void save()}>
              {busy ? "Saving…" : "Save"}
            </Button>
          </>
        )}
      </ActionBar>
    </>
  );
}
