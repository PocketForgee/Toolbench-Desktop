// Home, Browse, Group, Search, Library, Settings (07-android/app.html).
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { androidTools, byId, DESC, groups, hue, loadKeywords, metaOf, ORDER } from "../core/catalog";
import { fmtInt, relTime, type Grouping } from "../core/format";
import { search } from "../core/search";
import { useApp, type ThemePref } from "../core/store";
import { db, type DocMeta } from "../core/db";
import { BackupRows } from "./backup";
import { LicencesRow } from "./licences";
import type { CatalogTool, Category } from "../core/types";
import { CAT_ICON } from "../design/icons";
import { Button, Card, Chip, Dot, DropArea, Empty, List, ListRow, Section, Segmented, Tile } from "../ui/kit";
import { confirmBox, toast } from "../ui/feedback";
import { Icon } from "../design/Icon";
import { AppBar, Brand, IconButton, SubBar } from "./frame";
import { pickAndOpen } from "./openWith";

const TOTAL = fmtInt(androidTools.length);

function useOpenTool() {
  const navigate = useNavigate();
  return (id: string) => navigate({ to: "/tool/$id", params: { id } });
}

export function ToolRow({ t, sub, trail }: { t: CatalogTool; sub?: string; trail?: React.ReactNode }) {
  const open = useOpenTool();
  return (
    <ListRow icon={CAT_ICON[t.category] ?? "file"} title={t.name} sub={sub} trail={trail} onClick={() => open(t.id)} />
  );
}

export function PinButton({ id }: { id: string }) {
  const pinned = useApp((s) => s.pins.includes(id));
  const toggle = useApp((s) => s.togglePin);
  const name = byId.get(id)?.name ?? id;
  return (
    <IconButton
      icon="star"
      label={(pinned ? "Unpin " : "Pin ") + name}
      pressed={pinned}
      onClick={async () => toast((await toggle(id)) ? "Pinned" : "Unpinned", name)}
    />
  );
}

// ---------- Home ----------
export function Home() {
  const { recents, pins } = useApp();
  const open = useOpenTool();
  const shownPins = pins.filter((id) => byId.has(id)).slice(0, 6);
  const shownRecents = recents.filter((r) => byId.has(r.id)).slice(0, 4);
  return (
    <>
      <AppBar>
        <h1>
          <Brand />
        </h1>
        <Link to="/settings" className="ibtn" aria-label="Settings">
          <Icon name="gear" size={22} />
        </Link>
      </AppBar>
      <main className="main screen">
        <h1 className="vh">Home</h1>
        <Link to="/search" className="searchbar">
          <Icon name="search" size={20} />
          Search {TOTAL} tools
        </Link>
        <div className="sec">
          <DropArea title="Open a file" text="Or share one to Tool Kit from any app" note="nothing leaves this phone">
            <Button variant="primary" icon="plus" onClick={pickAndOpen}>
              Choose file
            </Button>
          </DropArea>
        </div>
        <Section
          title="Pinned"
          right={
            <Link to="/library" search={{ tab: "pinned" }} className="lnk">
              Edit
            </Link>
          }
        >
          {shownPins.length ? (
            <ul className="tiles">
              {shownPins.map((id) => {
                const t = byId.get(id)!;
                return (
                  <li key={id}>
                    <Tile icon={CAT_ICON[t.category] ?? "file"} label={t.name} onClick={() => open(id)} />
                  </li>
                );
              })}
            </ul>
          ) : (
            <Card>
              <Empty title="No pinned tools">Tap the star on any tool to keep it here</Empty>
            </Card>
          )}
        </Section>
        <Section
          title="Recent"
          right={
            shownRecents.length ? (
              <Link to="/library" className="lnk">
                See all
              </Link>
            ) : null
          }
        >
          <Card>
            {shownRecents.length ? (
              <List>
                {shownRecents.map((r) => (
                  <li key={r.id}>
                    <ToolRow t={byId.get(r.id)!} trail={<span className="w">{relTime(r.at)}</span>} />
                  </li>
                ))}
              </List>
            ) : (
              <Empty title="Nothing opened yet">Tools you open show up here</Empty>
            )}
          </Card>
        </Section>
        <Section
          title="Groups"
          right={
            <Link to="/browse" className="lnk">
              All 21
            </Link>
          }
        >
          <Card>
            <List>
              {ORDER.slice(0, 5).map((g) => (
                <li key={g}>
                  <GroupRow g={g} />
                </li>
              ))}
            </List>
          </Card>
        </Section>
      </main>
    </>
  );
}

const count = (g: Category) => groups[g].filter((t) => t.platforms.includes("android")).length;

function GroupRow({ g, desc }: { g: Category; desc?: boolean }) {
  return (
    <ListRow
      to={`/group/${encodeURIComponent(g)}`}
      lead={<Dot color={hue(g)} />}
      title={g}
      sub={desc ? DESC[g] : undefined}
      trail={<span className="w num">{count(g)}</span>}
      chev
    />
  );
}

// ---------- Browse ----------
export function Browse() {
  return (
    <>
      <AppBar>
        <h1>Browse</h1>
        <span className="w num" style={{ color: "var(--ink3)", fontSize: 14, paddingRight: 12 }}>
          {TOTAL} tools
        </span>
      </AppBar>
      <main className="main screen">
        <Card className="mt-2">
          <List>
            {ORDER.map((g) => (
              <li key={g}>
                <GroupRow g={g} desc />
              </li>
            ))}
          </List>
        </Card>
      </main>
    </>
  );
}

// ---------- Group ----------
export function Group({ name }: { name: Category }) {
  const list = (groups[name] ?? []).filter((t) => t.platforms.includes("android"));
  const [q, setQ] = useState("");
  const ql = useDeferredValue(q).trim().toLowerCase();
  const shown = ql ? list.filter((t) => t.name.toLowerCase().includes(ql)) : list;
  return (
    <>
      <SubBar title={name}>
        <span className="w num" style={{ color: "var(--ink3)", fontSize: 14, paddingRight: 12 }}>
          {list.length}
        </span>
      </SubBar>
      <main className="main screen">
        <p style={{ margin: "0 4px 12px", color: "var(--ink2)" }}>{DESC[name]}</p>
        <label className="sfield">
          <Icon name="search" size={20} />
          <span className="vh">Search in {name}</span>
          <input type="search" placeholder={`Search in ${name}`} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <p className="vh" role="status">
          {shown.length} tools
        </p>
        <Card className="mt-3">
          <List>
            {shown.length ? (
              shown.map((t) => (
                <li key={t.id} style={{ display: "flex", alignItems: "center" }}>
                  <ToolRow t={t} sub={metaOf(t) || undefined} />
                  <PinButton id={t.id} />
                </li>
              ))
            ) : (
              <li>
                <Empty title={`No ${name} tool matches “${q.trim()}”`}>
                  Try a shorter word, or search all {TOTAL} tools
                </Empty>
              </li>
            )}
          </List>
        </Card>
      </main>
    </>
  );
}

// ---------- Search ----------
const TRY = ["compress", "merge pdf", "resize", "qr code", "emi", "password", "unit converter"];

export function Search({ q0 = "" }: { q0?: string }) {
  const navigate = useNavigate();
  const [q, setQ] = useState(q0);
  const input = useRef<HTMLInputElement>(null);
  const dq = useDeferredValue(q).trim();
  const recents = useApp((s) => s.recents)
    .filter((r) => byId.has(r.id))
    .slice(0, 5);
  useEffect(() => input.current?.focus({ preventScroll: true }), []);
  const [, setKw] = useState(false);
  useEffect(() => {
    loadKeywords().then(() => setKw(true));
  }, []);
  useEffect(() => {
    navigate({ to: "/search", search: dq ? { q: dq } : {}, replace: true });
  }, [dq, navigate]);
  const results = dq ? search(androidTools, dq, 40) : [];
  const set = (v: string) => {
    setQ(v);
    input.current?.focus();
  };
  return (
    <>
      <AppBar sub>
        <IconBack />
        <label className="sfield">
          <input
            ref={input}
            type="search"
            placeholder={`Search ${TOTAL} tools`}
            aria-label="Search tools"
            autoComplete="off"
            enterKeyHint="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {q && <IconButton icon="x" size={20} label="Clear search" onClick={() => set("")} />}
        </label>
      </AppBar>
      <main className="main screen">
        {!dq ? (
          <>
            <Section title="Try">
              <div className="chips">
                {TRY.map((w) => (
                  <Chip key={w} onClick={() => set(w)}>
                    {w}
                  </Chip>
                ))}
              </div>
            </Section>
            {recents.length > 0 && (
              <Section title="Recent">
                <Card>
                  <List>
                    {recents.map((r) => (
                      <li key={r.id}>
                        <ToolRow t={byId.get(r.id)!} sub={byId.get(r.id)!.category} />
                      </li>
                    ))}
                  </List>
                </Card>
              </Section>
            )}
          </>
        ) : results.length ? (
          <>
            <p style={{ margin: "16px 4px 8px", color: "var(--ink3)", fontSize: 14 }} role="status">
              {results.length === 40 ? "Top 40" : results.length} result{results.length === 1 ? "" : "s"}
            </p>
            <Card>
              <List>
                {results.map((t) => (
                  <li key={t.id}>
                    <ToolRow t={t} sub={t.category + (metaOf(t) ? " · " + metaOf(t) : "")} />
                  </li>
                ))}
              </List>
            </Card>
          </>
        ) : (
          <Card className="mt-4">
            <Empty title={`No tool matches “${dq}”`}>Try a shorter word, like “pdf” or “resize”</Empty>
          </Card>
        )}
      </main>
    </>
  );
}

function IconBack() {
  const navigate = useNavigate();
  return <IconButton icon="back" label="Back" onClick={() => navigate({ to: "/" })} />;
}

// ---------- Library ----------
type Tab = "recent" | "pinned" | "pipelines" | "files";
export function Library({ tab = "recent" }: { tab?: Tab }) {
  const navigate = useNavigate();
  const { recents, pins, pipelines, clearRecents } = useApp();
  const open = useOpenTool();
  const rec = recents.filter((r) => byId.has(r.id));
  let body: React.ReactNode;
  if (tab === "files") {
    body = <YourFiles />;
  } else if (tab === "pinned") {
    const ids = pins.filter((id) => byId.has(id));
    body = (
      <Card>
        {ids.length ? (
          <List>
            {ids.map((id) => (
              <li key={id} style={{ display: "flex", alignItems: "center" }}>
                <ToolRow t={byId.get(id)!} sub={byId.get(id)!.category} />
                <PinButton id={id} />
              </li>
            ))}
          </List>
        ) : (
          <Empty title="No pinned tools">Tap the star on any tool to keep it on Home</Empty>
        )}
      </Card>
    );
  } else if (tab === "pipelines") {
    body = (
      <>
        <Card>
          {pipelines.length ? (
            <List>
              {pipelines.map((p) => (
                <li key={p.id}>
                  <div
                    className="row"
                    style={{ alignItems: "flex-start", flexDirection: "column", gap: 10, padding: 16 }}
                  >
                    <span className="chain" style={{ margin: 0 }}>
                      {p.steps.map((s, i) => (
                        <span key={s} style={{ display: "contents" }}>
                          {i > 0 && <Icon name="send" size={14} />}
                          <span>{byId.get(s)?.name ?? s}</span>
                        </span>
                      ))}
                    </span>
                    <span className="s num">Used {p.uses} times</span>
                    <Button style={{ minHeight: 40 }} onClick={() => open(p.steps[0]!)}>
                      Start
                    </Button>
                  </div>
                </li>
              ))}
            </List>
          ) : (
            <Empty title="No pipelines yet">Send a result to the same next tool twice and it is offered here</Empty>
          )}
        </Card>
        <p style={{ margin: "16px 4px", color: "var(--ink2)", fontSize: 14 }}>
          Finish a tool, then use Send to. The pair is kept here as a pipeline.
        </p>
      </>
    );
  } else {
    body = (
      <>
        <Card>
          {rec.length ? (
            <List>
              {rec.map((r) => (
                <li key={r.id}>
                  <ToolRow
                    t={byId.get(r.id)!}
                    sub={byId.get(r.id)!.category}
                    trail={<span className="w">{relTime(r.at)}</span>}
                  />
                </li>
              ))}
            </List>
          ) : (
            <Empty title="Nothing opened yet">Tools you open show up here</Empty>
          )}
        </Card>
        {rec.length > 0 && (
          <div style={{ marginTop: 16, display: "flex" }}>
            <Button
              onClick={async () => {
                const n = rec.length;
                if (
                  await confirmBox(
                    "Clear recent tools?",
                    `This removes ${n} tool${n > 1 ? "s" : ""} from Recent. Pinned tools stay.`,
                    "Clear",
                  )
                ) {
                  await clearRecents();
                  toast("Recent cleared");
                }
              }}
            >
              Clear recent
            </Button>
          </div>
        )}
      </>
    );
  }
  return (
    <>
      <AppBar>
        <h1>Library</h1>
      </AppBar>
      <main className="main screen">
        <div style={{ margin: "8px 0 16px" }}>
          <Segmented<Tab>
            label="Show"
            value={tab}
            choices={[
              ["recent", "Recent"],
              ["pinned", "Pinned"],
              ["pipelines", "Pipelines"],
              ["files", "Your files"],
            ]}
            onChange={(t) => navigate({ to: "/library", search: { tab: t }, replace: true })}
          />
        </div>
        {body}
      </main>
    </>
  );
}

/** Every studio document (notes, boards, designs), newest first; tap to open it in its tool. */
function YourFiles() {
  const [list, setList] = useState<DocMeta[] | null>(null);
  const [tick, setTick] = useState(0);
  const navigate = useNavigate();
  useEffect(() => {
    let live = true;
    void db.docList(null).then((l) => live && setList(l));
    return () => {
      live = false;
    };
  }, [tick]);
  const docs = (list ?? []).filter((d) => byId.has(d.tool));
  return (
    <Card>
      {list && !docs.length ? (
        <Empty title="Nothing made yet">Notes, boards, diagrams and designs you make in studios show up here</Empty>
      ) : (
        <List>
          {docs.map((d) => (
            <li key={d.id} style={{ display: "flex", alignItems: "center" }}>
              <button
                type="button"
                className="row"
                style={{ flex: 1, textAlign: "left", padding: "12px 16px" }}
                onClick={() => void navigate({ to: "/tool/$id", params: { id: d.tool }, search: { doc: d.id } })}
              >
                <strong>{d.title}</strong>
                <br />
                <span className="s">
                  {byId.get(d.tool)!.name} · {relTime(d.updated)}
                </span>
              </button>
              <Button
                aria-label={`Delete ${d.title}`}
                onClick={async () => {
                  if (await confirmBox(`Delete “${d.title}”?`, "It can't be brought back.", "Delete")) {
                    await db.docDelete(d.id);
                    setTick((t) => t + 1);
                  }
                }}
              >
                Delete
              </Button>
            </li>
          ))}
        </List>
      )}
    </Card>
  );
}

// ---------- Settings ----------
export function Settings() {
  const { theme, setTheme, grouping, setGrouping: setGroupingPref, recents, pins, clearRecents, resetPins } = useApp();
  const rec = recents.length;
  const offline = androidTools.filter((t) => !t.online).length;
  return (
    <>
      <AppBar>
        <h1>Settings</h1>
      </AppBar>
      <main className="main screen">
        <Section title="Appearance">
          <Segmented<ThemePref>
            label="Theme"
            value={theme}
            choices={[
              ["light", "Light"],
              ["dark", "Dark"],
              ["system", "System"],
            ]}
            onChange={setTheme}
          />
          <Segmented<Grouping>
            label="Numbers"
            value={grouping}
            choices={[
              ["auto", "Auto"],
              ["intl", "1,234,567"],
              ["in", "12,34,567"],
            ]}
            onChange={setGroupingPref}
          />
        </Section>
        <Section title="Your data" right={<small>Kept on this phone</small>}>
          <Card>
            <List>
              <li>
                <ListRow
                  icon="clock"
                  title="Clear recent"
                  sub={rec ? `${rec} tool${rec > 1 ? "s" : ""}` : "Nothing to clear"}
                  disabled={!rec}
                  onClick={async () => {
                    if (
                      await confirmBox(
                        "Clear recent tools?",
                        `This removes ${rec} tool${rec > 1 ? "s" : ""} from Recent.`,
                        "Clear",
                      )
                    ) {
                      await clearRecents();
                      toast("Recent cleared");
                    }
                  }}
                />
              </li>
              <li>
                <ListRow
                  icon="star"
                  title="Reset pinned tools"
                  sub={`${pins.length} pinned`}
                  onClick={async () => {
                    if (await confirmBox("Reset pinned tools?", "Your pins go back to the 8 starter tools.", "Reset")) {
                      await resetPins();
                      toast("Pins reset");
                    }
                  }}
                />
              </li>
              <BackupRows />
            </List>
          </Card>
        </Section>
        <Section title="About">
          <Card>
            <div className="kv">
              <span>Version</span>
              <span className="num">{__APP_VERSION__}</span>
            </div>
            <div className="kv">
              <span>Tools</span>
              <span className="num">{TOTAL}</span>
            </div>
            <div className="kv">
              <span>Work without internet</span>
              <span className="num">{fmtInt(offline)}</span>
            </div>
            <div className="kv">
              <span>Files uploaded</span>
              <span className="num">None</span>
            </div>
            <List>
              <li>
                <LicencesRow />
              </li>
            </List>
          </Card>
        </Section>
      </main>
    </>
  );
}
