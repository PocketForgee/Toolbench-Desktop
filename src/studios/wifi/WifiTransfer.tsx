// Wi-Fi File Transfer: the engine serves files on the LAN address only (crates/engine/src/wifi.rs), behind a random
// token that the QR code and the address carry. Leaving this screen stops it; so do 30 idle minutes.
import { PC } from "../../ui/motion";
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { pickFiles, saveFiles, savedIn } from "../../core/files";
import { fmtBytes } from "../../core/format";
import { needsApp, toSrc } from "../../core/jobs";
import { ActionBar } from "../../shell/frame";
import { useOpener } from "../../shell/opener";
import { useHold } from "../../shell/unsaved";
import { matrixSvg, qrMatrix } from "../../tools/_lib/qr";
import { svgSrc } from "../../tools/_lib/svg";
import { toast } from "../../ui/feedback";
import { Ready, copyText, errorText, type AnyDef } from "../../templates/common";
import { Button, Card, Section } from "../../ui/kit";

type Got = { path: string; name: string; size: number; mime: string };
type Status = { running: boolean; url: string | null; sent: number; received: Got[] };

export default function WifiTransfer({ def }: { def: AnyDef }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [url, setUrl] = useState("");
  const [qr, setQr] = useState("");
  const [shared, setShared] = useState<string[]>([]);
  const [saved, setSaved] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const running = !!status?.running;
  const got = status?.received ?? [];
  useHold(got.length > saved);

  useEffect(() => () => void invoke("wifi_stop").catch(() => undefined), []);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => void invoke<Status>("wifi_status").then(setStatus), 1000);
    return () => clearInterval(t);
  }, [running]);

  const start = async () => {
    setErr(null);
    setBusy(true);
    try {
      needsApp();
      const u = await invoke<string>("wifi_start", { files: [] });
      setUrl(u);
      setQr(svgSrc(matrixSvg(await qrMatrix(u), 8)));
      setShared([]);
      setSaved(0);
      setStatus(await invoke<Status>("wifi_status"));
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const add = async () => {
    const files = await pickFiles([], true);
    if (!files.length) return;
    try {
      await invoke("wifi_add", { files: await Promise.all(files.map(toSrc)) });
      setShared((s) => [...s, ...files.map((f) => f.name)]);
    } catch (e) {
      setErr(errorText(e));
    }
  };
  useOpener(add);

  const stop = async () => {
    await invoke("wifi_stop");
    setStatus(await invoke<Status>("wifi_status"));
  };

  const save = async () => {
    const n = await saveFiles(got.slice(saved));
    if (n) {
      setSaved(got.length);
      toast(`Saved ${n} file${n === 1 ? "" : "s"} to ${savedIn()}`);
    }
  };

  return (
    <>
      <main className="main screen">
        <Ready
          def={def}
          when={!running}
          title="Send files over Wi-Fi"
          button={status ? "Start again" : "Start"}
          disabled={busy}
          onPick={() => void start()}
        />
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
        {!running && !PC && (
          <Card>
            <p style={{ margin: 0 }}>
              Put both devices on the same Wi-Fi and tap Start. On the other device, scan the code with its camera or
              type the address into its browser.
            </p>
            <p className="what" style={{ margin: "8px 0 0" }}>
              Files go straight between the two, not through the internet. The link is plain HTTP, so use a Wi-Fi you
              trust. Sharing stops when you leave this screen or after 30 minutes with nothing sent.
            </p>
          </Card>
        )}
        {running && (
          <Card>
            <img
              src={qr}
              alt="QR code with the address to open"
              width={232}
              height={232}
              style={{ display: "block", margin: "0 auto" }}
            />
            <p
              style={{
                margin: "12px 0 0",
                textAlign: "center",
                overflowWrap: "anywhere",
                fontFamily: "var(--mono, monospace)",
              }}
            >
              {url}
            </p>
            <div style={{ display: "flex", justifyContent: "center", marginTop: 8 }}>
              <Button onClick={() => void copyText(url)}>Copy address</Button>
            </div>
          </Card>
        )}
        {(running || shared.length > 0) && (
          <Section title="Sending">
            {shared.length ? (
              <p style={{ margin: 0, overflowWrap: "anywhere" }}>
                {shared.join(" · ")}
                <span className="what"> · downloaded {status?.sent ?? 0} times</span>
              </p>
            ) : (
              <p className="what" style={{ margin: 0 }}>
                Nothing yet. Add files and they appear on the other device's page when it reloads.
              </p>
            )}
          </Section>
        )}
        {got.length > 0 && (
          <Section
            title="Received"
            right={
              <Button disabled={saved >= got.length} onClick={() => void save()}>
                {saved >= got.length ? "Saved" : "Save to Downloads"}
              </Button>
            }
          >
            {got.map((g) => (
              <p key={g.path} style={{ margin: "0 0 4px", overflowWrap: "anywhere" }}>
                {g.name} <span className="what">{fmtBytes(g.size)}</span>
              </p>
            ))}
          </Section>
        )}
      </main>
      <ActionBar>
        {running ? (
          <>
            <Button variant="primary" grow onClick={() => void add()}>
              Add files to send
            </Button>
            <Button onClick={() => void stop()}>Stop</Button>
          </>
        ) : (
          <Button variant="primary" grow disabled={busy} onClick={() => void start()}>
            {status ? "Start again" : "Start"}
          </Button>
        )}
      </ActionBar>
    </>
  );
}
