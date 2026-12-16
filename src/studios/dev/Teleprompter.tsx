// Teleprompter: scroll a script at a steady speed in big text, full screen, with mirror for a beam-splitter glass.
// Tap or Space to pause; the script is kept on this device.
import { useEffect, useRef, useState } from "react";
import { useNoAd } from "../../core/store";
import { ActionBar } from "../../shell/frame";
import { About, type AnyDef } from "../../templates/common";
import { Button, Section } from "../../ui/kit";

const KEY = "utk.teleprompter";
type Prefs = { text: string; speed: number; size: number; mirror: boolean };
const load = (): Prefs => {
  try {
    return {
      text: "",
      speed: 40,
      size: 40,
      mirror: false,
      ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Prefs>),
    };
  } catch {
    return { text: "", speed: 40, size: 40, mirror: false };
  }
};

export default function Teleprompter({ def }: { def: AnyDef }) {
  const [p, setP] = useState(load);
  const [run, setRun] = useState<"off" | "paused" | "on">("off");
  useNoAd(run !== "off");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(p)), [p]);

  useEffect(() => {
    if (run !== "on") return;
    let last = performance.now();
    let pos = box.current?.scrollTop ?? 0;
    let raf = 0;
    const tick = (t: number) => {
      const el = box.current;
      if (!el) return;
      pos += ((t - last) / 1000) * p.speed;
      last = t;
      el.scrollTop = pos;
      if (pos >= el.scrollHeight - el.clientHeight) setRun("paused");
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run, p.speed]);

  useEffect(() => {
    if (run === "off") return;
    const key = (e: KeyboardEvent) => {
      if (e.key === " ") {
        e.preventDefault();
        setRun((r) => (r === "on" ? "paused" : "on"));
      } else if (e.key === "Escape") setRun("off");
      else if (e.key === "ArrowUp") setP((x) => ({ ...x, speed: Math.min(300, x.speed + 5) }));
      else if (e.key === "ArrowDown") setP((x) => ({ ...x, speed: Math.max(5, x.speed - 5) }));
    };
    window.addEventListener("keydown", key);
    void navigator.wakeLock?.request("screen").catch(() => {});
    return () => window.removeEventListener("keydown", key);
  }, [run]);

  if (run !== "off")
    return (
      <div
        role="dialog"
        aria-label="Teleprompter"
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 50,
          background: "#000",
          color: "#fff",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          ref={box}
          onClick={() => setRun(run === "on" ? "paused" : "on")}
          style={{
            flex: 1,
            overflow: "hidden",
            padding: "45vh 8vw",
            fontSize: p.size,
            lineHeight: 1.5,
            fontWeight: 500,
            whiteSpace: "pre-wrap",
            transform: p.mirror ? "scaleX(-1)" : undefined,
          }}
        >
          {p.text}
        </div>
        <div
          style={{
            position: "absolute",
            top: "45vh",
            left: 0,
            right: 0,
            borderTop: "2px solid rgb(255 255 255 / 0.25)",
            pointerEvents: "none",
          }}
        />
        <div style={{ display: "flex", gap: 8, padding: 12, justifyContent: "center", background: "#111" }}>
          <Button onClick={() => setP({ ...p, speed: Math.max(5, p.speed - 10) })} aria-label="Slower">
            −
          </Button>
          <Button onClick={() => setRun(run === "on" ? "paused" : "on")}>{run === "on" ? "Pause" : "Go"}</Button>
          <Button onClick={() => setP({ ...p, speed: Math.min(300, p.speed + 10) })} aria-label="Faster">
            +
          </Button>
          <Button onClick={() => setRun("off")}>Stop</Button>
        </div>
      </div>
    );

  return (
    <>
      <main className="main screen" style={{ paddingBottom: 160 }}>
        <About def={def} />
        <textarea
          className="field"
          aria-label="Script"
          placeholder="Paste or type your script"
          rows={12}
          value={p.text}
          onChange={(e) => setP({ ...p, text: e.target.value })}
        />
        <Section title="Settings">
          <label className="lf">
            <span>Speed: {p.speed} px a second</span>
            <input
              type="range"
              min={5}
              max={300}
              step={5}
              value={p.speed}
              onChange={(e) => setP({ ...p, speed: Number(e.target.value) })}
            />
          </label>
          <label className="lf">
            <span>Text size: {p.size} px</span>
            <input
              type="range"
              min={20}
              max={96}
              step={2}
              value={p.size}
              onChange={(e) => setP({ ...p, size: Number(e.target.value) })}
            />
          </label>
          <label className="lf inline">
            <input type="checkbox" checked={p.mirror} onChange={(e) => setP({ ...p, mirror: e.target.checked })} />
            <span>Mirror (for teleprompter glass)</span>
          </label>
        </Section>
        <p className="what">Tap the text or press Space to pause; arrow keys change the speed; Esc stops.</p>
      </main>
      <ActionBar>
        <Button variant="primary" grow disabled={!p.text.trim()} onClick={() => setRun("on")}>
          Start
        </Button>
      </ActionBar>
    </>
  );
}
