// Display Refresh Rate Test: counts the frames the screen draws for 3 seconds and takes the median gap, then shows
// a block moving one step a frame so stutter is easy to see. Power saving can cap the rate; that shows here too.
import { useEffect, useRef, useState } from "react";
import { About, type AnyDef } from "../../templates/common";
import { Button, Card } from "../../ui/kit";
import { refreshRate } from "./math";

export default function RefreshRate({ def }: { def: AnyDef }) {
  const [run, setRun] = useState(0);
  const [res, setRes] = useState<ReturnType<typeof refreshRate>>(null);
  const [busy, setBusy] = useState(false);
  const block = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!run) return;
    const times: number[] = [];
    let raf = 0;
    let x = 0;
    const tick = (t: number) => {
      times.push(t);
      x = (x + 8) % 320;
      if (block.current) block.current.style.transform = `translateX(${x}px)`;
      if (t - times[0]! < 3000) raf = requestAnimationFrame(tick);
      else {
        setRes(refreshRate(times));
        setBusy(false);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run]);

  return (
    <main className="main screen">
      <About def={def} />
      <div
        style={{
          position: "relative",
          height: 48,
          maxWidth: 360,
          margin: "12px auto",
          background: "var(--color-paper)",
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        <div
          ref={block}
          style={{
            position: "absolute",
            left: 0,
            top: 8,
            width: 32,
            height: 32,
            borderRadius: 6,
            background: "var(--color-accent)",
          }}
        />
      </div>
      <Card>
        <div style={{ textAlign: "center", padding: 12 }}>
          <div className="num" style={{ fontSize: 56, fontWeight: 700 }}>
            {busy ? "…" : res ? `${res.hz} Hz` : "—"}
          </div>
          {res && !busy && (
            <div className="what num">
              Measured {res.measured.toFixed(1)} Hz over {res.frames} frames · {res.dropped} slow frames
            </div>
          )}
        </div>
      </Card>
      <Button
        variant="primary"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setRes(null);
          setRun((n) => n + 1);
        }}
      >
        {res ? "Test again" : "Start"}
      </Button>
      <p className="what">
        Keep your hands off the screen while it measures. Phones with an adaptive rate may run at 60 Hz until something
        moves; battery saver can cap it.
      </p>
    </main>
  );
}
