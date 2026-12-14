// Settings → Back up all data / Restore: every tracker, document and setting in one password-encrypted file.
import { invoke } from "@tauri-apps/api/core";
import { useState } from "react";
import { openFd, pickFiles, saveFiles } from "../core/files";
import { inTauri } from "../core/ipc";
import { errorText } from "../templates/common";
import { confirmBox, toast } from "../ui/feedback";
import { BottomSheet, Button, ListRow } from "../ui/kit";

type Mode = "make" | "restore";

export function BackupRows() {
  const [mode, setMode] = useState<Mode | null>(null);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const close = () => {
    setMode(null);
    setPw("");
    setPw2("");
    setErr(null);
  };
  const go = async () => {
    setErr(null);
    if (!inTauri()) return setErr("Backups need the app.");
    if (mode === "make") {
      if (pw.length < 8) return setErr("Use at least 8 characters.");
      if (pw !== pw2) return setErr("The two passwords don't match.");
    }
    setBusy(true);
    try {
      if (mode === "make") {
        const out = await invoke<{ path: string; name: string }>("backup_make", { password: pw });
        if (await saveFiles([{ path: out.path, name: out.name, mime: "application/octet-stream" }]))
          toast("Backup saved", out.name);
        close();
      } else {
        const [f] = await pickFiles([], false);
        if (!f) return;
        if (
          !(await confirmBox(
            "Replace everything with this backup?",
            "Your current trackers, documents and settings are replaced by the backup's.",
            "Restore",
          ))
        )
          return;
        const n = await invoke<number>("backup_restore", {
          src: { name: f.name, fd: await openFd(f.uri) },
          password: pw,
        });
        close();
        toast("Restored", `${n} items. Reopening…`);
        setTimeout(() => location.reload(), 800);
      }
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <li>
        <ListRow
          icon="save"
          title="Back up all data"
          sub="Trackers, documents and settings, in one encrypted file"
          chev
          onClick={() => setMode("make")}
        />
      </li>
      <li>
        <ListRow
          icon="upload"
          title="Restore from a backup"
          sub="Replaces what's here now"
          chev
          onClick={() => setMode("restore")}
        />
      </li>
      <BottomSheet open={!!mode} onClose={close} title={mode === "make" ? "Back up all data" : "Restore a backup"}>
        <div style={{ display: "grid", gap: 12 }}>
          <p className="what">
            {mode === "make"
              ? "The file is encrypted with this password (Argon2id and AES-256-GCM). Without it the backup can't be opened, by you or anyone else."
              : "Type the password the backup was made with, then pick the file."}
          </p>
          <label className="lf">
            <span>Password</span>
            <input
              className="field"
              type="password"
              autoComplete={mode === "make" ? "new-password" : "current-password"}
              value={pw}
              onChange={(e) => setPw(e.target.value)}
            />
          </label>
          {mode === "make" && (
            <label className="lf">
              <span>Password again</span>
              <input
                className="field"
                type="password"
                autoComplete="new-password"
                value={pw2}
                onChange={(e) => setPw2(e.target.value)}
              />
            </label>
          )}
          {err && (
            <p className="err-inline" role="alert">
              {err}
            </p>
          )}
          <Button variant="primary" onClick={() => void go()} disabled={busy || !pw}>
            {busy ? "Working…" : mode === "make" ? "Make backup" : "Pick backup file"}
          </Button>
        </div>
      </BottomSheet>
    </>
  );
}
