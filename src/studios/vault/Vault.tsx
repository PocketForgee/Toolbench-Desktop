// Password Vault: entries encrypted with a master password (Argon2id + AES-256-GCM, in Rust; src-tauri/src/vault.rs).
// Locks after 2 minutes without a touch, or 30 seconds in the background; a copied password is cleared from the
// clipboard after 30 seconds. Every change is saved at once.
import { invoke } from "@tauri-apps/api/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { inTauri } from "../../core/ipc";
import { saveFiles } from "../../core/files";
import { ActionBar } from "../../shell/frame";
import { About, errorText, type AnyDef } from "../../templates/common";
import { confirmBox, toast } from "../../ui/feedback";
import { BottomSheet, Button, Card, Empty, Section } from "../../ui/kit";
import { blank, generate, parseEntries, reused, search, type Entry } from "./model";

const IDLE_MS = 2 * 60_000;
const HIDDEN_MS = 30_000;
const CLEAR_MS = 30_000;

type Phase = "loading" | "none" | "locked" | "open";

let clearTimer: ReturnType<typeof setTimeout> | undefined;
async function copySecret(text: string, what: string) {
  // Windows: keeps Clipboard History from recording it (no such command on Android, so it just fails).
  await invoke("clip_ignore").catch(() => {});
  await navigator.clipboard.writeText(text);
  clearTimeout(clearTimer);
  clearTimer = setTimeout(() => void navigator.clipboard.writeText("").catch(() => {}), CLEAR_MS);
  toast(`${what} copied`, "Cleared from the clipboard in 30 seconds.");
}

function PasswordForm({ create, submit }: { create: boolean; submit(pw: string): Promise<void> }) {
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const go = async () => {
    setErr(null);
    if (create && pw !== again) return setErr("The two passwords don't match.");
    setBusy(true);
    try {
      await submit(pw);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
      setPw("");
      setAgain("");
    }
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void go();
      }}
    >
      <Card>
        <label className="lf">
          <span>Master password</span>
          <input
            className="field"
            type="password"
            autoComplete={create ? "new-password" : "current-password"}
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            autoFocus
          />
        </label>
        {create && (
          <label className="lf">
            <span>Type it again</span>
            <input
              className="field"
              type="password"
              autoComplete="new-password"
              value={again}
              onChange={(e) => setAgain(e.target.value)}
            />
          </label>
        )}
      </Card>
      {create && (
        <p className="what">
          Use a long passphrase you'll remember, like four random words. <strong>It can't be recovered:</strong> if you
          forget it, the vault can't be opened by anyone, including this app.
        </p>
      )}
      {err && (
        <p className="err-inline" role="alert">
          {err}
        </p>
      )}
      <Button variant="primary" type="submit" disabled={busy || !pw || (create && !again)}>
        {busy ? "Working…" : create ? "Create vault" : "Unlock"}
      </Button>
    </form>
  );
}

function Editor({
  entry,
  onSave,
  onDelete,
  onClose,
}: {
  entry: Entry;
  onSave(e: Entry): void;
  onDelete(): void;
  onClose(): void;
}) {
  const [e, setE] = useState(entry);
  const [show, setShow] = useState(false);
  const field = (k: "title" | "user" | "url", label: string, type = "text") => (
    <label className="lf">
      <span>{label}</span>
      <input
        className="field"
        type={type}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        value={e[k]}
        onChange={(x) => setE({ ...e, [k]: x.target.value })}
      />
    </label>
  );
  return (
    <BottomSheet open onClose={onClose} title={entry.title ? `Edit ${entry.title}` : "New entry"}>
      {field("title", "Name (site or app)")}
      {field("user", "User name or email")}
      <label className="lf">
        <span>Password</span>
        <span style={{ display: "flex", gap: 8 }}>
          <input
            className="field mono"
            type={show ? "text" : "password"}
            autoComplete="off"
            spellCheck={false}
            value={e.pass}
            onChange={(x) => setE({ ...e, pass: x.target.value })}
          />
          <Button type="button" onClick={() => setShow(!show)}>
            {show ? "Hide" : "Show"}
          </Button>
        </span>
      </label>
      <button type="button" className="chip" onClick={() => (setE({ ...e, pass: generate(20) }), setShow(true))}>
        Generate a strong password
      </button>
      {field("url", "Web address", "url")}
      <label className="lf">
        <span>Note</span>
        <textarea className="field" rows={3} value={e.note} onChange={(x) => setE({ ...e, note: x.target.value })} />
      </label>
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        {entry.title && <Button onClick={onDelete}>Delete</Button>}
        <span style={{ flex: 1 }} />
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="primary"
          disabled={!e.title.trim()}
          onClick={() => onSave({ ...e, title: e.title.trim(), updated: Date.now() })}
        >
          Save
        </Button>
      </div>
    </BottomSheet>
  );
}

export default function Vault({ def }: { def: AnyDef }) {
  const [phase, setPhase] = useState<Phase>(inTauri() ? "loading" : "none");
  const [list, setList] = useState<Entry[]>([]);
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Entry | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const idle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hiddenAt = useRef(0);

  const lock = useCallback(() => {
    clearTimeout(idle.current);
    setList([]);
    setEdit(null);
    setShown(null);
    setQ("");
    setPhase("locked");
    void invoke("vault_lock").catch(() => {});
  }, []);

  useEffect(() => {
    if (!inTauri()) return;
    invoke<{ exists: boolean }>("vault_status").then(
      (s) => setPhase(s.exists ? "locked" : "none"),
      () => setPhase("none"),
    );
    return () => void invoke("vault_lock").catch(() => {});
  }, []);

  // Auto-lock: no touch for 2 minutes, or 30 seconds away from the app.
  useEffect(() => {
    if (phase !== "open") return;
    const poke = () => {
      clearTimeout(idle.current);
      idle.current = setTimeout(lock, IDLE_MS);
    };
    const vis = () => {
      if (document.visibilityState === "hidden") hiddenAt.current = Date.now();
      else if (hiddenAt.current && Date.now() - hiddenAt.current > HIDDEN_MS) lock();
    };
    poke();
    const evs = ["pointerdown", "keydown", "scroll"] as const;
    // Captured, as the Windows window scrolls a box inside the page.
    const how = { passive: true, capture: true };
    evs.forEach((e) => window.addEventListener(e, poke, how));
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearTimeout(idle.current);
      evs.forEach((e) => window.removeEventListener(e, poke, how));
      document.removeEventListener("visibilitychange", vis);
    };
  }, [phase, lock]);

  const commit = async (next: Entry[]) => {
    try {
      await invoke("vault_save", { json: JSON.stringify(next) });
      setList(next);
      return true;
    } catch (e) {
      const m = errorText(e);
      toast("Not saved", m);
      if (/locked/i.test(m)) lock();
      return false;
    }
  };

  const found = useMemo(() => search(list, q), [list, q]);
  const twice = useMemo(() => reused(list), [list]);

  if (!inTauri())
    return (
      <main className="main screen">
        <About def={def} />
        <p className="err-inline">
          The vault keeps its file in the app's private storage; open it in the Android or Windows app.
        </p>
      </main>
    );

  return (
    <>
      <main className="main screen" style={{ paddingBottom: 140 }}>
        <About def={def} />
        {phase === "loading" && <p className="what">Opening…</p>}
        {phase === "none" && (
          <PasswordForm
            create
            submit={async (pw) => {
              await invoke("vault_create", { password: pw });
              setList([]);
              setPhase("open");
            }}
          />
        )}
        {phase === "locked" && (
          <PasswordForm
            create={false}
            submit={async (pw) => {
              setList(parseEntries(await invoke<string>("vault_unlock", { password: pw })));
              setPhase("open");
            }}
          />
        )}
        {phase === "open" && (
          <>
            <input
              className="field"
              type="search"
              placeholder={`Search ${list.length} entries`}
              aria-label="Search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            {!list.length && <Empty title="No passwords yet">Tap Add to save your first one.</Empty>}
            {found.map((e) => (
              <Card key={e.id}>
                <div className="opt" style={{ alignItems: "flex-start" }}>
                  <span style={{ minWidth: 0 }}>
                    <strong>{e.title}</strong>
                    {twice.has(e.id) && <small className="err-inline"> · password used twice</small>}
                    <br />
                    <small className="what">{e.user || e.url || "—"}</small>
                    {shown === e.id && (
                      <div className="mono" style={{ wordBreak: "break-all", marginTop: 4 }}>
                        {e.pass}
                      </div>
                    )}
                  </span>
                </div>
                <div className="chips" style={{ marginTop: 6 }}>
                  {e.user && (
                    <button type="button" className="chip" onClick={() => void copySecret(e.user, "User name")}>
                      Copy user
                    </button>
                  )}
                  {e.pass && (
                    <button type="button" className="chip" onClick={() => void copySecret(e.pass, "Password")}>
                      Copy password
                    </button>
                  )}
                  {e.pass && (
                    <button type="button" className="chip" onClick={() => setShown(shown === e.id ? null : e.id)}>
                      {shown === e.id ? "Hide" : "Show"}
                    </button>
                  )}
                  <button type="button" className="chip" onClick={() => setEdit(e)}>
                    Edit
                  </button>
                </div>
              </Card>
            ))}
            <Section title="Vault">
              <div className="chips">
                <button
                  type="button"
                  className="chip"
                  onClick={() =>
                    void invoke<{ path: string; name: string; mime: string }>("vault_export").then(
                      (f) => saveFiles([f]),
                      (e: unknown) => toast("Couldn't export", errorText(e)),
                    )
                  }
                >
                  Save an encrypted copy
                </button>
                <button type="button" className="chip" onClick={() => setChanging(true)}>
                  Change master password
                </button>
              </div>
            </Section>
          </>
        )}
      </main>
      {phase === "open" && (
        <ActionBar>
          <Button onClick={lock}>Lock</Button>
          <Button variant="primary" grow onClick={() => setEdit(blank(Date.now()))}>
            Add
          </Button>
        </ActionBar>
      )}
      {changing && (
        <BottomSheet open onClose={() => setChanging(false)} title="Change master password">
          <PasswordForm
            create
            submit={async (pw) => {
              await invoke("vault_change", { json: JSON.stringify(list), password: pw });
              setChanging(false);
              toast("Master password changed");
            }}
          />
        </BottomSheet>
      )}
      {edit && (
        <Editor
          entry={edit}
          onClose={() => setEdit(null)}
          onSave={async (e) => {
            const next = list.some((x) => x.id === e.id) ? list.map((x) => (x.id === e.id ? e : x)) : [...list, e];
            if (await commit(next)) setEdit(null);
          }}
          onDelete={async () => {
            if (!(await confirmBox(`Delete ${edit.title}?`, "The saved password is gone for good.", "Delete"))) return;
            if (await commit(list.filter((x) => x.id !== edit.id))) setEdit(null);
          }}
        />
      )}
    </>
  );
}
