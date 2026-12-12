// Text Snippet Library and Bookmark Manager: a searchable list kept in the app's database on this device.
import { useEffect, useMemo, useState } from "react";
import { db } from "../core/db";
import { pickFiles, readTextFile, shareText } from "../core/files";
import { ActionBar } from "../shell/frame";
import { About, copyText, saveText, type AnyDef } from "../templates/common";
import { Button, Card, Empty, Section } from "../ui/kit";
import { normalUrl, parseBookmarksHtml, search, tagsOf, toBookmarksHtml, type Item } from "./saved/model";

type Draft = { id: string | null; title: string; body: string; tags: string };
const EMPTY: Draft = { id: null, title: "", body: "", tags: "" };

export default function SavedList({ def }: { def: AnyDef }) {
  const links = def.id === "bookmark-manager";
  const key = `list:${def.id}`;
  const [items, setItems] = useState<Item[]>([]);
  const [q, setQ] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    db.setting(key).then(
      (v) => v && setItems(JSON.parse(v) as Item[]),
      () => {},
    );
  }, [key]);

  const save = (next: Item[]) => {
    setItems(next);
    void db.setSetting(key, JSON.stringify(next));
  };
  const shown = useMemo(() => search(items, q).sort((a, b) => b.at - a.at), [items, q]);
  const allTags = useMemo(() => [...new Set(items.flatMap((i) => i.tags))].sort(), [items]);

  const commit = () => {
    if (!draft) return;
    const body = links ? normalUrl(draft.body) : draft.body;
    if (links && !body) return setErr("That isn't a web address. Try example.com/page.");
    if (!body || !body.trim()) return setErr(links ? "Add the link." : "Write the snippet.");
    const title = draft.title.trim() || (links ? new URL(body).hostname : body.trim().split("\n")[0]!.slice(0, 60));
    const it: Item = {
      id: draft.id ?? `${Date.now()}`,
      title,
      body,
      tags: tagsOf(draft.tags),
      at: draft.id ? (items.find((i) => i.id === draft.id)?.at ?? Date.now()) : Date.now(),
    };
    save(draft.id ? items.map((i) => (i.id === draft.id ? it : i)) : [it, ...items]);
    setDraft(null);
    setErr(null);
  };
  const importHtml = async () => {
    const [f] = await pickFiles(["text/html"], false);
    if (!f) return;
    const got = parseBookmarksHtml(await readTextFile(f));
    const have = new Set(items.map((i) => i.body));
    const fresh = got.filter((g) => !have.has(g.body));
    save([...fresh, ...items]);
    setNote(
      `Imported ${fresh.length} bookmark${fresh.length === 1 ? "" : "s"}${got.length > fresh.length ? ` (${got.length - fresh.length} already here)` : ""}.`,
    );
  };

  return (
    <>
      <main className="main screen" style={{ paddingBottom: 200 }}>
        <About def={def} />
        {draft ? (
          <Section title={draft.id ? "Edit" : links ? "New bookmark" : "New snippet"}>
            <Card>
              <label className="field">
                <span>{links ? "Link" : "Snippet"}</span>
                {links ? (
                  <input
                    className="input"
                    inputMode="url"
                    value={draft.body}
                    onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                    placeholder="example.com/page"
                    autoFocus
                  />
                ) : (
                  <textarea
                    className="input"
                    rows={6}
                    value={draft.body}
                    onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                    autoFocus
                  />
                )}
              </label>
              <label className="field">
                <span>Title (optional)</span>
                <input
                  className="input"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                />
              </label>
              <label className="field">
                <span>Tags, separated by commas</span>
                <input
                  className="input"
                  value={draft.tags}
                  onChange={(e) => setDraft({ ...draft, tags: e.target.value })}
                  placeholder="work, email"
                />
              </label>
              {err && (
                <p className="err-inline" role="alert">
                  {err}
                </p>
              )}
            </Card>
          </Section>
        ) : (
          <>
            <label className="field">
              <span>
                Search
                {allTags.length
                  ? ` (or #tag: ${allTags
                      .slice(0, 6)
                      .map((t) => `#${t}`)
                      .join(" ")})`
                  : ""}
              </span>
              <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            {note && <p className="what">{note}</p>}
            {shown.length ? (
              <Section title={`${shown.length} of ${items.length}`}>
                {shown.map((it) => (
                  <Card key={it.id}>
                    <b>{it.title}</b>
                    <p
                      className={links ? "what" : "mono"}
                      style={{
                        whiteSpace: links ? "nowrap" : "pre-wrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        maxHeight: 120,
                      }}
                    >
                      {it.body}
                    </p>
                    {it.tags.length > 0 && <p className="what">{it.tags.map((t) => `#${t}`).join(" ")}</p>}
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                      <Button variant="primary" onClick={() => void copyText(it.body)}>
                        Copy
                      </Button>
                      {links && <Button onClick={() => void shareText(it.body, it.title)}>Share</Button>}
                      <Button
                        onClick={() =>
                          setDraft({ id: it.id, title: it.title, body: it.body, tags: it.tags.join(", ") })
                        }
                      >
                        Edit
                      </Button>
                      <Button
                        onClick={() => {
                          if (armed !== it.id) return setArmed(it.id);
                          save(items.filter((i) => i.id !== it.id));
                          setArmed(null);
                        }}
                      >
                        {armed === it.id ? "Tap again to delete" : "Delete"}
                      </Button>
                    </div>
                  </Card>
                ))}
              </Section>
            ) : (
              <Empty title={items.length ? "Nothing matches" : links ? "No bookmarks yet" : "No snippets yet"}>
                {items.length
                  ? "Try fewer words."
                  : links
                    ? "Add a link, or import the bookmarks file your browser exports."
                    : "Save text you type often: replies, addresses, code."}
              </Empty>
            )}
          </>
        )}
      </main>
      <ActionBar>
        {draft ? (
          <>
            <Button
              onClick={() => {
                setDraft(null);
                setErr(null);
              }}
            >
              Cancel
            </Button>
            <Button variant="primary" grow onClick={commit}>
              Save
            </Button>
          </>
        ) : (
          <>
            {links && <Button onClick={() => void importHtml()}>Import</Button>}
            {items.length > 0 && (
              <Button
                onClick={() =>
                  void (links
                    ? saveText("bookmarks.html", toBookmarksHtml(items), "text/html")
                    : saveText("snippets.json", JSON.stringify(items, null, 2), "application/json"))
                }
              >
                Export
              </Button>
            )}
            <Button variant="primary" grow onClick={() => setDraft(EMPTY)}>
              {links ? "Add bookmark" : "Add snippet"}
            </Button>
          </>
        )}
      </ActionBar>
    </>
  );
}
