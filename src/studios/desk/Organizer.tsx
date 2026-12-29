// Bulk File Organizer and Photo Organizer by Date: preview every move, then apply; the last run can be
// undone, even after a restart (the moves are kept in settings). Nothing is overwritten or deleted.
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { db } from "../../core/db";
import { fmtInt } from "../../core/format";
import { useFolderOpener } from "../../shell/opener";
import { useHold } from "../../shell/unsaved";
import { Ready, errorText, type AnyDef } from "../../templates/common";
import { toast } from "../../ui/feedback";
import { Button, Card, Empty, Section, Segmented } from "../../ui/kit";
import { byFolder, cancelWalk, pickFolder, relTo, reveal, useWalkCount, type Move, type Moved } from "./desk";

type Plan = { moves: Move[]; from_exif: number };
type Last = { root: string; done: Move[]; made: string[] };

const SORT: [string, string][] = [
  ["type", "By kind"],
  ["ext", "By extension"],
  ["month", "By month changed"],
];
const PHOTO: [string, string][] = [
  ["photo:year", "2026 / 2026-12"],
  ["photo:month", "2026-12"],
  ["photo:day", "2026 / 2026-12-13"],
];

export default function Organizer({ def }: { def: AnyDef }) {
  const photos = def.id === "photo-organizer-by-date";
  const key = `organize:last:${def.id}`;
  const [root, setRoot] = useState<string | null>(null);
  const [by, setBy] = useState(photos ? "photo:year" : "type");
  const [deep, setDeep] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [last, setLast] = useState<Last | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const seen = useWalkCount(busy);

  useEffect(() => {
    void db.setting(key).then((v) => v && setLast(JSON.parse(v) as Last));
  }, [key]);

  const preview = async (dir = root, b = by, d = deep) => {
    if (!dir) return;
    setErr(null);
    setBusy(true);
    try {
      setPlan(await invoke<Plan>("fs_plan", { root: dir, by: b, deep: d }));
    } catch (e) {
      const t = errorText(e);
      if (t !== "Cancelled") setErr(t);
    } finally {
      setBusy(false);
    }
  };
  const open = async (d: string) => {
    setRoot(d);
    await preview(d);
  };
  const choose = async () => {
    try {
      const d = await pickFolder();
      if (d) await open(d);
    } catch (e) {
      setErr(errorText(e));
    }
  };
  useFolderOpener(([d]) => !busy && d && void open(d));
  const remember = async (l: Last | null) => {
    setLast(l);
    await db.setSetting(key, l ? JSON.stringify(l) : "");
  };
  const report = (r: Moved, verb: string) =>
    toast(
      `${verb} ${fmtInt(r.done.length)} file${r.done.length === 1 ? "" : "s"}`,
      r.failed.length ? `${r.failed.length} couldn't move: ${r.failed[0]?.[1]}` : undefined,
    );

  // Files on their way can't be stopped halfway, and closing then would lose the way back.
  const [moving, setMoving] = useState(false);
  useHold(moving);
  const apply = async () => {
    if (!root || !plan?.moves.length) return;
    setBusy(true);
    setMoving(true);
    try {
      const r = await invoke<Moved>("fs_apply", { root, moves: plan.moves });
      report(r, "Moved");
      await remember({ root, done: r.done, made: r.made });
      setPlan(null);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
      setMoving(false);
    }
  };
  const undo = async () => {
    if (!last) return;
    setBusy(true);
    setMoving(true);
    try {
      const r = await invoke<Moved>("fs_undo", last);
      report(r, "Put back");
      // What couldn't go back can be tried again.
      const left = r.failed.map(([m]) => ({ from: m.to, to: m.from }));
      await remember(left.length ? { ...last, done: left } : null);
      if (root) await preview();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
      setMoving(false);
    }
  };

  const groups = plan && root ? byFolder(root, plan.moves) : [];

  return (
    <main className="main screen" style={{ paddingBottom: 120 }}>
      <Ready
        def={def}
        when={!root && !busy && !err}
        title="Choose a folder to tidy"
        button="Choose a folder"
        onPick={() => void choose()}
      >
        <Card>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Button variant="primary" disabled={busy} onClick={() => void choose()}>
              {root ? "Choose another folder" : "Choose a folder"}
            </Button>
            {busy && !moving && <Button onClick={() => void cancelWalk()}>Cancel</Button>}
          </div>
          {root && <p style={{ margin: "8px 0 0", overflowWrap: "anywhere" }}>{root}</p>}
          <div style={{ marginTop: 12 }}>
            <Segmented
              label={photos ? "Folders" : "Sort"}
              value={by}
              choices={photos ? PHOTO : SORT}
              disabled={busy}
              onChange={(v) => {
                setBy(v);
                void preview(root, v);
              }}
            />
          </div>
          {photos && (
            <label className="lf inline" style={{ marginTop: 8 }}>
              <input
                type="checkbox"
                checked={deep}
                disabled={busy}
                onChange={(e) => {
                  setDeep(e.target.checked);
                  void preview(root, by, e.target.checked);
                }}
              />
              <span>Include photos in subfolders</span>
            </label>
          )}
          <p className="what" style={{ margin: "8px 0 0" }}>
            {photos
              ? "Photos and videos go into date folders inside this folder, by the date the camera saved (EXIF), else the date the file last changed."
              : "Files directly in this folder go into subfolders inside it. Subfolders and hidden files stay where they are."}{" "}
            A name that's taken gets " (2)"; nothing is overwritten.
          </p>
          {busy && (
            <p className="what" aria-live="polite">
              Working… {seen ? `${fmtInt(seen)} items` : ""}
            </p>
          )}
          {err && (
            <p className="err-inline" role="alert">
              {err}
            </p>
          )}
        </Card>
      </Ready>

      {last && (
        <Section
          title="Last run"
          right={
            <Button disabled={busy} onClick={() => void undo()}>
              Undo
            </Button>
          }
        >
          <p style={{ margin: 0, overflowWrap: "anywhere" }}>
            Moved {fmtInt(last.done.length)} files in {last.root}
          </p>
        </Section>
      )}

      {plan && !busy && root && (
        <Section
          title={`Preview: ${fmtInt(plan.moves.length)} file${plan.moves.length === 1 ? "" : "s"} to move`}
          right={
            plan.moves.length > 0 && (
              <Button variant="primary" onClick={() => void apply()}>
                Move files
              </Button>
            )
          }
        >
          {plan.moves.length === 0 ? (
            <Empty title="Everything is already in place" />
          ) : (
            <>
              {photos && (
                <p className="what" style={{ marginTop: 0 }}>
                  {fmtInt(plan.from_exif)} dated by the camera, {fmtInt(plan.moves.length - plan.from_exif)} by the file
                  date.
                </p>
              )}
              {groups.slice(0, 60).map(([dir, n]) => (
                <p key={dir} style={{ margin: "0 0 4px", display: "flex", justifyContent: "space-between" }}>
                  <span style={{ overflowWrap: "anywhere" }}>{dir}</span>
                  <span className="num">{fmtInt(n)}</span>
                </p>
              ))}
              <details style={{ marginTop: 8 }}>
                <summary>Every move</summary>
                {plan.moves.slice(0, 1000).map((m) => (
                  <p key={m.from} className="what" style={{ margin: "2px 0", overflowWrap: "anywhere" }}>
                    {relTo(root, m.from)} → {relTo(root, m.to)}
                  </p>
                ))}
              </details>
              <div style={{ marginTop: 8 }}>
                <Button onClick={() => void reveal(root)}>Show folder in Explorer</Button>
              </div>
            </>
          )}
        </Section>
      )}
    </main>
  );
}
