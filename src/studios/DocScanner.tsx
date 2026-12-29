// Document Scanner: photograph pages, drag each page's corners onto the paper, then one PDF. The engine straightens
// each page (the perspective step), cleans it up and writes the PDF (crates/engine/src/pdfw.rs). Nothing is uploaded.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { readAll } from "../core/bytes";
import { byteFile, pickFiles, saveFiles, savedIn } from "../core/files";
import { runJob } from "../core/jobs";
import { ActionBar } from "../shell/frame";
import { useOpener } from "../shell/opener";
import { useUnsaved } from "../shell/unsaved";
import { Ready, errorText, type AnyDef } from "../templates/common";
import { Button, Card, Section, Segmented } from "../ui/kit";
import { cameraError, grab, openCamera, stamp, writeOut } from "./camera";

type Pt = [number, number];
type Page = { url: string; corners: [Pt, Pt, Pt, Pt] };
type Look = "color" | "gray" | "bw";

const INSET: Page["corners"] = [
  [0.04, 0.04],
  [0.96, 0.04],
  [0.96, 0.96],
  [0.04, 0.96],
];
const CORNER = ["top left", "top right", "bottom right", "bottom left"];

const LOOK_OPS: Record<Look, object[]> = {
  color: [{ op: "autoLevels" }],
  gray: [{ op: "gray" }, { op: "autoLevels" }],
  bw: [{ op: "gray" }, { op: "autoLevels" }, { op: "adjust", brightness: 0.06, contrast: 0.5, saturation: 0 }],
};

/** A picked photo as a JPEG data URL, at most 3000 px on its long side. */
async function fromFile(bytes: Uint8Array): Promise<string> {
  const bmp = await createImageBitmap(new Blob([bytes as BlobPart])).catch(() => {
    throw new Error("That file isn't a photo this device can open.");
  });
  const k = Math.min(1, 3000 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c.toDataURL("image/jpeg", 0.9);
}

function Corners({ page, onChange }: { page: Page; onChange(c: Page["corners"]): void }) {
  const box = useRef<HTMLDivElement>(null);
  const move = (i: number, p: Pt) => {
    const c = page.corners.map((q, k) => (k === i ? p.map((v) => Math.min(1, Math.max(0, v))) : q)) as Page["corners"];
    onChange(c);
  };
  const drag = (i: number) => (e: PointerEvent<HTMLButtonElement>) => {
    if (!(e.buttons & 1) || !box.current) return;
    const r = box.current.getBoundingClientRect();
    move(i, [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]);
  };
  const key = (i: number) => (e: KeyboardEvent) => {
    const d = e.shiftKey ? 0.02 : 0.005;
    const [x, y] = page.corners[i]!;
    const to: Record<string, Pt> = {
      ArrowLeft: [x - d, y],
      ArrowRight: [x + d, y],
      ArrowUp: [x, y - d],
      ArrowDown: [x, y + d],
    };
    if (to[e.key]) {
      e.preventDefault();
      move(i, to[e.key]!);
    }
  };
  const pts = page.corners.map(([x, y]) => `${x * 100},${y * 100}`).join(" ");
  return (
    <div ref={box} style={{ position: "relative", touchAction: "none", userSelect: "none" }}>
      <img
        src={page.url}
        alt="The page photo"
        style={{ width: "100%", display: "block", borderRadius: 8 }}
        draggable={false}
      />
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
        aria-hidden
      >
        <polygon
          points={pts}
          fill="rgba(80,140,255,0.15)"
          stroke="#3b82f6"
          strokeWidth={0.6}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {page.corners.map(([x, y], i) => (
        <button
          key={i}
          type="button"
          aria-label={`Move the ${CORNER[i]} corner (arrow keys)`}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={drag(i)}
          onKeyDown={key(i)}
          style={{
            position: "absolute",
            left: `${x * 100}%`,
            top: `${y * 100}%`,
            width: 44,
            height: 44,
            marginLeft: -22,
            marginTop: -22,
            borderRadius: "50%",
            border: "3px solid #3b82f6",
            background: "rgba(255,255,255,0.55)",
            touchAction: "none",
          }}
        />
      ))}
    </div>
  );
}

export default function DocScanner({ def }: { def: AnyDef }) {
  const video = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [pages, setPages] = useState<Page[]>([]);
  const [edit, setEdit] = useState<number | null>(null);
  const [look, setLook] = useState<Look>("bw");
  const [size, setSize] = useState("a4");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);
  useEffect(() => {
    if (stream && video.current) {
      video.current.srcObject = stream;
      void video.current.play().catch(() => {});
    }
  }, [stream]);

  const { kept } = useUnsaved(pages, pages.length > 0);
  const add = (url: string) =>
    setPages((p) => {
      setEdit(p.length);
      return [...p, { url, corners: INSET }];
    });
  const camera = async () => {
    setErr(null);
    setEdit(null);
    try {
      setStream(await openCamera("environment", true));
    } catch (e) {
      setErr(cameraError(e));
    }
  };
  const capture = () => {
    const v = video.current;
    if (!v?.videoWidth) return;
    navigator.vibrate?.(40);
    add(grab(v, false, 0.9));
    stream?.getTracks().forEach((t) => t.stop());
    setStream(null);
  };
  const photos = async () => {
    setErr(null);
    const files = await pickFiles(["image/*"], true);
    for (const f of files) {
      try {
        add(await fromFile(await readAll(byteFile(f), 60 << 20, "photo")));
      } catch (e) {
        setErr(errorText(e));
      }
    }
  };
  useOpener(photos);
  const makePdf = async () => {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const shots = await writeOut(
        pages.map((p, i) => ({ name: `page-${String(i + 1).padStart(2, "0")}.jpg`, url: p.url })),
      );
      const r = await runJob(
        "images-pdf",
        { files: shots },
        {
          page: size,
          orient: "auto",
          marginMm: 0,
          maxSide: 2400,
          quality: look === "color" ? 80 : 75,
          name: `scan-${stamp()}`,
          pageOps: pages.map((p) => [{ op: "perspective", corners: p.corners }, ...LOOK_OPS[look]]),
        },
        new AbortController().signal,
      );
      if (r.errors.length) throw new Error(r.errors[0]![1]);
      const n = await saveFiles(r.outputs);
      if (n) kept();
      setMsg(n ? `Saved a ${pages.length}-page PDF to ${savedIn()}.` : null);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const page = edit != null ? pages[edit] : undefined;

  return (
    <>
      <main className="main screen">
        <Ready
          def={def}
          when={!stream && !pages.length}
          title="Scan paper into a PDF"
          button="Scan a page"
          onPick={() => void camera()}
          more={["Add photos", () => void photos()]}
        />
        {stream && (
          <Card>
            <video
              ref={video}
              playsInline
              muted
              aria-label="Camera view"
              style={{ width: "100%", borderRadius: 12, background: "#000" }}
            />
            <p className="what">Lay the page flat in good light, fill the screen with it, then capture.</p>
          </Card>
        )}
        {page && edit != null && (
          <Section title={`Page ${edit + 1}: drag the corners onto the paper's corners`}>
            <Corners
              page={page}
              onChange={(c) => setPages((p) => p.map((q, i) => (i === edit ? { ...q, corners: c } : q)))}
            />
          </Section>
        )}
        {pages.length > 0 && (
          <Section title={`${pages.length} ${pages.length === 1 ? "page" : "pages"}`}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {pages.map((p, i) => (
                <div key={i} style={{ display: "grid", gap: 4, width: 96 }}>
                  <button
                    type="button"
                    onClick={() => setEdit(i)}
                    aria-label={`Edit page ${i + 1}`}
                    aria-pressed={edit === i}
                    style={{
                      padding: 0,
                      border: edit === i ? "2px solid #3b82f6" : "2px solid transparent",
                      borderRadius: 8,
                    }}
                  >
                    <img
                      src={p.url}
                      alt=""
                      style={{ width: "100%", height: 120, objectFit: "cover", borderRadius: 6, display: "block" }}
                    />
                  </button>
                  <Button
                    onClick={() => {
                      setPages((ps) => ps.filter((_, k) => k !== i));
                      setEdit(null);
                    }}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
            <Segmented<Look>
              label="Clean-up"
              value={look}
              choices={[
                ["bw", "Black & white"],
                ["gray", "Gray"],
                ["color", "Colour"],
              ]}
              onChange={setLook}
            />
            <Segmented<string>
              label="Page"
              value={size}
              choices={[
                ["a4", "A4"],
                ["letter", "Letter"],
                ["fit", "As scanned"],
              ]}
              onChange={setSize}
            />
          </Section>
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
        {stream ? (
          <Button variant="primary" grow onClick={capture}>
            Capture page
          </Button>
        ) : (
          <>
            <Button onClick={() => void camera()}>{pages.length ? "Scan another" : "Scan a page"}</Button>
            <Button onClick={() => void photos()}>Add photos</Button>
            {pages.length > 0 && (
              <Button variant="primary" grow disabled={busy} onClick={() => void makePdf()}>
                {busy ? "Making PDF…" : "Make PDF"}
              </Button>
            )}
          </>
        )}
      </ActionBar>
    </>
  );
}
