// Screen Eyedropper: reads the pixel under the mouse anywhere on screen (Win32 GetPixel in desktop.rs).
// Ctrl keeps the colour and Esc stops, so picking never clicks into another app.
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
import { db } from "../../core/db";
import { needsApp } from "../../core/jobs";
import { hex, hslText, nearestName, rgbText, type RGB } from "../../tools/_lib/color";
import { About, copyText, errorText, type AnyDef } from "../../templates/common";
import { Button, Card, Empty, Section } from "../../ui/kit";

type Pixel = { x: number; y: number; rgb: [number, number, number]; ctrl: boolean; esc: boolean };
const KEY = "eyedropper:colors";
const rgbOf = (p: [number, number, number]): RGB => ({ r: p[0], g: p[1], b: p[2], a: 1 });

export default function Eyedropper({ def }: { def: AnyDef }) {
  const [picking, setPicking] = useState(false);
  const [live, setLive] = useState<Pixel | null>(null);
  const [kept, setKept] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const ctrlWas = useRef(false);

  useEffect(() => {
    void db.setting(KEY).then((v) => v && setKept(JSON.parse(v) as string[]));
  }, []);
  const save = (list: string[]) => {
    setKept(list);
    void db.setSetting(KEY, JSON.stringify(list));
  };

  useEffect(() => {
    if (!picking) return;
    const t = setInterval(() => {
      invoke<Pixel>("screen_pixel").then(
        (p) => {
          setLive(p);
          if (p.esc) setPicking(false);
          // Keep on the moment Ctrl goes down, once per press.
          if (p.ctrl && !ctrlWas.current) {
            const h = hex(rgbOf(p.rgb));
            setKept((k) => {
              const next = [h, ...k.filter((x) => x !== h)].slice(0, 24);
              void db.setSetting(KEY, JSON.stringify(next));
              return next;
            });
          }
          ctrlWas.current = p.ctrl;
        },
        (e) => {
          setErr(errorText(e));
          setPicking(false);
        },
      );
    }, 50);
    return () => clearInterval(t);
  }, [picking]);

  const start = () => {
    setErr(null);
    try {
      needsApp();
      ctrlWas.current = true; // a Ctrl already held doesn't count
      setPicking(true);
    } catch (e) {
      setErr(errorText(e));
    }
  };

  const c = live ? rgbOf(live.rgb) : null;
  const formats = (x: RGB) => [hex(x), rgbText(x), hslText(x)];

  return (
    <main className="main screen" style={{ paddingBottom: 120 }}>
      <About def={def} />
      <Card>
        <div style={{ display: "flex", gap: 8 }}>
          {picking ? (
            <Button variant="primary" onClick={() => setPicking(false)}>
              Stop
            </Button>
          ) : (
            <Button variant="primary" onClick={start}>
              Start picking
            </Button>
          )}
        </div>
        <p className="what" style={{ margin: "8px 0 0" }}>
          Move the pointer over any colour on any screen and press <kbd>Ctrl</kbd> to keep it. Press <kbd>Esc</kbd> to
          stop. You can keep several in a row.
        </p>
        {c && (
          <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 12 }}>
            <div
              aria-hidden
              style={{
                width: 64,
                height: 64,
                borderRadius: 12,
                background: hex(c),
                border: "1px solid var(--color-line)",
              }}
            />
            <div>
              <p style={{ margin: 0, fontSize: 22 }} className="num">
                {hex(c)}
              </p>
              <p className="what" style={{ margin: 0 }}>
                {rgbText(c)} · {nearestName(c)} · at {live!.x}, {live!.y}
              </p>
            </div>
          </div>
        )}
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
      </Card>
      <Section title="Kept colours" right={kept.length > 0 && <Button onClick={() => save([])}>Clear</Button>}>
        {kept.length === 0 ? (
          <Empty title="None yet">Colours you keep with Ctrl appear here.</Empty>
        ) : (
          kept.map((h) => {
            const x = rgbOf([parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
            return (
              <div
                key={h}
                style={{ display: "flex", gap: 8, alignItems: "center", margin: "0 0 8px", flexWrap: "wrap" }}
              >
                <div
                  aria-hidden
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 8,
                    background: h,
                    border: "1px solid var(--color-line)",
                  }}
                />
                {formats(x).map((f) => (
                  <Button key={f} onClick={() => void copyText(f)}>
                    {f}
                  </Button>
                ))}
                <Button aria-label={`Remove ${h}`} onClick={() => save(kept.filter((k) => k !== h))}>
                  ×
                </Button>
              </div>
            );
          })
        )}
      </Section>
    </main>
  );
}
