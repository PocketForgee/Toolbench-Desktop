// Device & Battery Info: the phone's maker, model, Android version, memory, storage, screen and battery (from the
// Kotlin plugin), or from Windows (android-plugin/src/desktop.rs). Read only; nothing leaves the device.
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { inTauri } from "../../core/ipc";
import { ActionBar } from "../../shell/frame";
import { About, copyText, errorText, type AnyDef } from "../../templates/common";
import { Button, Card, Section } from "../../ui/kit";
import { onAndroid } from "./bridge";

type Info = Record<string, string | number>;
const gb = (b: number) => `${(b / 1024 ** 3).toFixed(1)} GB`;
const dur = (ms: number) =>
  `${Math.floor(ms / 86400000)} d ${Math.floor((ms / 3600000) % 24)} h ${Math.floor((ms / 60000) % 60)} min`;

/** Groups of label and value from the plugin's answer and the web view's own facts. */
export function rows(a: Info | null, web: Info): [string, [string, string][]][] {
  const groups: [string, [string, string][]][] = [];
  if (a) {
    const n = (k: string) => Number(a[k]);
    groups.push(
      [
        "Phone",
        [
          ["Maker", String(a.maker)],
          ["Model", `${a.model} (${a.device})`],
          ["Android", `${a.android} (API ${a.sdk})`],
          ["Security patch", String(a.patch)],
          ["Processor", `${a.cores} cores · ${a.abis}`],
          ["Up for", dur(n("uptimeMs"))],
        ],
      ],
      [
        "Memory",
        [
          ["RAM", `${gb(n("ramFree"))} free of ${gb(n("ramTotal"))}`],
          ["Storage", `${gb(n("storageFree"))} free of ${gb(n("storageTotal"))}`],
        ],
      ],
      [
        "Screen",
        [
          ["Resolution", `${a.screenW} × ${a.screenH} px`],
          ["Density", `${a.dpi} dpi (${Math.round(n("xdpi"))} × ${Math.round(n("ydpi"))} real)`],
          [
            "Refresh rate",
            `${Math.round(n("refresh"))} Hz now · supports ${String(a.refreshModes).split(",").join(", ")} Hz`,
          ],
        ],
      ],
    );
    if (a.battery != null)
      groups.push([
        "Battery",
        [
          ["Charge", `${a.battery}%`],
          ["Status", `${a.status} · ${a.plug}`],
          ["Health", String(a.health)],
          ["Temperature", `${a.tempC} °C`],
          ["Voltage", `${(n("voltageMv") / 1000).toFixed(2)} V`],
          ["Type", String(a.technology || "—")],
        ],
      ]);
  }
  groups.push(["This app's view", Object.entries(web).map(([k, v]) => [k, String(v)] as [string, string])]);
  return groups;
}

function webFacts(): Info {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return {
    "Screen (CSS px)": `${screen.width} × ${screen.height} at ${window.devicePixelRatio}×`,
    Window: `${window.innerWidth} × ${window.innerHeight}`,
    "Touch points": nav.maxTouchPoints,
    "CPU threads": nav.hardwareConcurrency ?? "—",
    ...(nav.deviceMemory ? { "Memory (rounded)": `${nav.deviceMemory} GB` } : {}),
    Language: nav.language,
    "Time zone": Intl.DateTimeFormat().resolvedOptions().timeZone,
    "Colour scheme": matchMedia("(prefers-color-scheme: dark)").matches ? "Dark" : "Light",
    Engine: /Chrome\/(\d+)/.exec(nav.userAgent)?.[0]?.replace("/", " ") ?? nav.userAgent.slice(0, 60),
  };
}

export default function DeviceInfo({ def }: { def: AnyDef }) {
  const [a, setA] = useState<Info | null>(null);
  const [web, setWeb] = useState<Info>(webFacts);
  const [pc, setPc] = useState<[string, [string, string][]][]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (onAndroid())
      invoke<Info>("plugin:toolkit|device_info").then(
        (r) => setA(r),
        (e: unknown) => setErr(errorText(e)),
      );
    else {
      if (inTauri()) invoke<typeof pc>("plugin:toolkit|device_info").then(setPc, (e: unknown) => setErr(errorText(e)));
      const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean }> };
      nav.getBattery?.().then(
        (b) => setWeb((w) => ({ ...w, Battery: `${Math.round(b.level * 100)}%${b.charging ? " · charging" : ""}` })),
        () => {},
      );
    }
  }, [n]);
  const groups = [...pc, ...rows(a, web)];
  return (
    <>
      <main className="main screen" style={{ paddingBottom: 140 }}>
        <About def={def} />
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
        {groups.map(([title, list]) => (
          <Section key={title} title={title}>
            <Card>
              {list.map(([k, v]) => (
                <div key={k} className="opt">
                  <span>{k}</span>
                  <span className="num" style={{ textAlign: "right" }}>
                    {v}
                  </span>
                </div>
              ))}
            </Card>
          </Section>
        ))}
      </main>
      <ActionBar>
        <Button
          onClick={() => {
            setWeb(webFacts());
            setN(n + 1);
          }}
        >
          Refresh
        </Button>
        <Button
          variant="primary"
          grow
          onClick={() =>
            void copyText(groups.map(([t, l]) => `${t}\n${l.map(([k, v]) => `  ${k}: ${v}`).join("\n")}`).join("\n\n"))
          }
        >
          Copy all
        </Button>
      </ActionBar>
    </>
  );
}
