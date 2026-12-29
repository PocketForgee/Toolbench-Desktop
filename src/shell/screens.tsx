// Home, Browse, Group, Search, Library, Settings (07-android/app.html; the 2026-12 redesign mockups).
import { lazy, Suspense, useDeferredValue, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { byId, DESC, groups, hereTools, hue, loadBlurbs, loadKeywords, metaOf, ORDER, PLATFORM } from "../core/catalog";
import { dayGroup, fmtInt, relTime, type Grouping } from "../core/format";
import { search } from "../core/search";
import { adPrivacy, useApp, type ThemePref } from "../core/store";
import { db, type DocMeta } from "../core/db";
import { BackupRows } from "./backup";
import { LicencesRow } from "./licences";
import type { CatalogTool, Category } from "../core/types";
import { CAT_ICON } from "../design/icons";
import { chipOf, kindsOf, lookOf } from "../design/toolIcon";
import { Button, Card, Chip, DropArea, Empty, IconBadge, List, ListRow, Section, Segmented, Tile } from "../ui/kit";
import { confirmBox, toast } from "../ui/feedback";
import { PC, useFlip } from "../ui/motion";
import { Icon } from "../design/Icon";
import { AppBar, Brand, IconButton, SubBar } from "./frame";
import { openWith, pickAndOpen } from "./openWith";
import { FileCard, useRecentFiles } from "../ui/pcStart";

const PcSettings =
  __PC__ || import.meta.env.DEV ? lazy(() => import("./desktop").then((m) => ({ default: m.PcSettings }))) : null;

const TOTAL = fmtInt(hereTools.length);
const OFFLINE = hereTools.filter((t) => !t.online).length;

function useOpenTool() {
  const navigate = useNavigate();
  return (id: string) => navigate({ to: "/tool/$id", params: { id } });
}

/** A tool in a list: its own icon on its group's pastel, the name, one line under it, and what trails. */
export function ToolRow({ t, sub, trail }: { t: CatalogTool; sub?: string; trail?: React.ReactNode }) {
  const open = useOpenTool();
  return (
    <ListRow
      icon={lookOf(t).icon}
      tint={hue(t.category)}
      title={t.name}
      sub={sub}
      trail={trail}
      onClick={() => open(t.id)}
    />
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

/** One line under each tool's name: what it does, once the lines have loaded. */
function useBlurbs() {
  const [b, setB] = useState<Record<string, string> | null>(null);
  useEffect(() => {
    let live = true;
    void loadBlurbs().then((x) => live && setB(x));
    return () => {
      live = false;
    };
  }, []);
  return b;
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
        <span className="badge-ok" title={`${fmtInt(OFFLINE)} of ${TOTAL} tools work without internet`}>
          <Icon name="shieldok" size={16} />
          Offline ready
        </span>
      </AppBar>
      <main className="main screen">
        <h1 className="vh">Home</h1>
        <Link to="/search" className="searchbar">
          <Icon name="search" size={20} />
          Search {TOTAL} offline tools
        </Link>
        <div className="sec">
          <DropArea title="Open any file" text="See the tools that work on it" note="nothing leaves this phone">
            <Button variant="primary" icon="plus" onClick={pickAndOpen}>
              Choose file
            </Button>
          </DropArea>
        </div>
        <Section
          title="Pinned tools"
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
                    <Tile icon={lookOf(t).icon} label={t.name} onClick={() => open(id)} />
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
              <Empty title="Nothing opened yet">
                Tools you open show up here. <Link to="/browse">Browse all {TOTAL}</Link>
              </Empty>
            )}
          </Card>
        </Section>
      </main>
    </>
  );
}

const count = (g: Category) => groups[g].filter((t) => t.platforms.includes(PLATFORM)).length;

// ---------- Browse ----------
/** Groups as a two-column grid, with a search over every tool and group at the top. */
export function Browse() {
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q).trim();
  const [, setKw] = useState(false);
  useEffect(() => {
    if (dq) void loadKeywords().then(() => setKw(true));
  }, [dq]);
  const ql = dq.toLowerCase();
  const gs = ql ? ORDER.filter((g) => g.toLowerCase().includes(ql) || DESC[g].toLowerCase().includes(ql)) : ORDER;
  const results = dq ? search(hereTools, dq, 40) : [];
  return (
    <>
      <AppBar>
        <h1 className="big">Browse</h1>
        <span className="countpill num">{TOTAL} tools</span>
      </AppBar>
      <main className="main screen">
        <label className="sfield big">
          <Icon name="search" size={20} />
          <span className="vh">Search tools and groups</span>
          <input
            type="search"
            placeholder={`Search all ${TOTAL} tools or groups`}
            autoComplete="off"
            enterKeyHint="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {q && <IconButton icon="x" size={20} label="Clear search" onClick={() => setQ("")} />}
        </label>
        {gs.length > 0 && (
          <ul className="cats" aria-label="Groups">
            {gs.map((g) => (
              <li key={g}>
                <Link to="/group/$name" params={{ name: g }} className="cat">
                  <IconBadge icon={CAT_ICON[g] ?? "file"} tint={hue(g)} size={22} />
                  <span className="cat-tx">
                    <span className="cat-h">
                      <b>{g}</b>
                      <span className="countpill sm num">{count(g)}</span>
                    </span>
                    <span className="cat-d">{DESC[g]}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {dq && (
          <Section title={results.length ? `${results.length === 40 ? "Top 40" : results.length} tools` : "Tools"}>
            <Card>
              {results.length ? (
                <List>
                  {results.map((t) => (
                    <li key={t.id}>
                      <ToolRow t={t} sub={t.category + (metaOf(t) ? ", " + metaOf(t) : "")} />
                    </li>
                  ))}
                </List>
              ) : (
                <Empty title={`No tool matches “${dq}”`}>Try a shorter word, like “pdf” or “resize”</Empty>
              )}
            </Card>
          </Section>
        )}
      </main>
    </>
  );
}

// ---------- Group ----------
export function Group({ name }: { name: Category }) {
  const list = (groups[name] ?? []).filter((t) => t.platforms.includes(PLATFORM));
  const [q, setQ] = useState("");
  const [chip, setChip] = useState("All");
  const blurbs = useBlurbs();
  const chips = kindsOf(list);
  const hasMore = chips.length > 0 && list.some((t) => chipOf(t, chips) === "More");
  const ql = useDeferredValue(q).trim().toLowerCase();
  const shown = list.filter(
    (t) =>
      (chip === "All" || chipOf(t, chips) === chip) &&
      (!ql || t.name.toLowerCase().includes(ql) || blurbs?.[t.id]?.toLowerCase().includes(ql)),
  );
  return (
    <>
      <SubBar title={name} sub={DESC[name]}>
        <span className="countpill num">{list.length}</span>
      </SubBar>
      <main className="main screen">
        <label className="sfield">
          <Icon name="search" size={20} />
          <span className="vh">Search in {name}</span>
          <input type="search" placeholder={`Search in ${name}`} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        {chips.length > 0 && (
          <div className="strip chips-row" role="radiogroup" aria-label="Show">
            {["All", ...chips, ...(hasMore ? ["More"] : [])].map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                className="chip"
                aria-checked={chip === c}
                onClick={() => setChip(c)}
              >
                {c}
              </button>
            ))}
          </div>
        )}
        <p className="vh" role="status">
          {shown.length} tools
        </p>
        <Card className="mt-3">
          <List>
            {shown.length ? (
              shown.map((t) => (
                <li key={t.id} className="pinrow">
                  <ToolRow t={t} sub={[blurbs?.[t.id], metaOf(t)].filter(Boolean).join(". ") || undefined} />
                  <PinButton id={t.id} />
                </li>
              ))
            ) : (
              <li>
                <Empty title={q.trim() ? `No ${name} tool matches “${q.trim()}”` : "Nothing here"}>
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
  const results = dq ? search(hereTools, dq, 40) : [];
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

async function clearRecentAsk(n: number, clear: () => Promise<void>) {
  if (
    await confirmBox(
      PC ? "Clear recent tools and files?" : "Clear recent tools?",
      `This removes ${n} tool${n > 1 ? "s" : ""} from Recent${PC ? ", and the list of files you opened. The files themselves stay" : ""}. Pinned tools stay.`,
      "Clear",
    )
  ) {
    await clear();
    toast("Recent cleared");
  }
}

export function Library({ tab = "recent" }: { tab?: Tab }) {
  const navigate = useNavigate();
  const { recents, pins, pipelines, clearRecents } = useApp();
  const open = useOpenTool();
  const rec = recents.filter((r) => byId.has(r.id));
  const pinList = useRef<HTMLUListElement>(null);
  useFlip(pinList, pins.join());
  let body: React.ReactNode;
  if (tab === "files") {
    body = <YourFiles />;
  } else if (tab === "pinned") {
    const ids = pins.filter((id) => byId.has(id));
    body = ids.length ? (
      <ul ref={pinList} className="cardrows">
        {ids.map((id) => (
          <li key={id} className="pinrow">
            <ToolRow t={byId.get(id)!} sub={byId.get(id)!.category} />
            <PinButton id={id} />
          </li>
        ))}
      </ul>
    ) : (
      <Card>
        <Empty icon="star" title="No pinned tools">
          Tap the star on any tool to keep it on Home
        </Empty>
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
            <Empty icon="flow" title="No pipelines yet">
              Send a result to the same next tool twice and it is offered here
            </Empty>
          )}
        </Card>
        <p style={{ margin: "16px 4px", color: "var(--ink2)", fontSize: 14 }}>
          Finish a tool, then pick a tool under Continue with. The pair is kept here as a pipeline.
        </p>
      </>
    );
  } else if (!rec.length) {
    body = (
      <Card>
        <Empty icon="clock" title="Nothing opened yet">
          Tools you open show up here
        </Empty>
      </Card>
    );
  } else {
    const days: [string, typeof rec][] = [];
    for (const r of rec) {
      const g = dayGroup(r.at);
      if (days.at(-1)?.[0] !== g) days.push([g, []]);
      days.at(-1)![1].push(r);
    }
    body = days.map(([g, rs]) => (
      <section key={g} className="day-sec">
        <h2 className="divider">{g}</h2>
        <ul className="cardrows">
          {rs.map((r) => (
            <li key={r.id} className="pinrow">
              <ToolRow t={byId.get(r.id)!} sub={`${byId.get(r.id)!.category}, ${relTime(r.at)}`} />
              <PinButton id={r.id} />
            </li>
          ))}
        </ul>
      </section>
    ));
  }
  return (
    <>
      <AppBar>
        <h1 className="big">Library</h1>
        {tab === "recent" && rec.length > 0 && (
          <Button className="small" onClick={() => clearRecentAsk(rec.length, clearRecents)}>
            Clear
          </Button>
        )}
      </AppBar>
      <main className="main screen lib-main">
        <div className="lib-tabs" style={{ margin: "8px 0 16px" }}>
          <Segmented<Tab>
            label="Show"
            value={tab}
            choices={[
              ["recent", "Recent"],
              ["pinned", "Pinned"],
              ["pipelines", "Pipelines"],
              ["files", "Files"],
            ]}
            onChange={(t) => navigate({ to: "/library", search: { tab: t }, replace: true })}
          />
        </div>
        {body}
      </main>
    </>
  );
}

/** Files opened from this PC lately; one opens again with a tool of choice (Windows). */
function OpenedFiles() {
  const files = useRecentFiles([], 24);
  if (!files.length) return null;
  return (
    <>
      <h2 className="divider">Opened from this PC</h2>
      <div className="fcards">
        {files.map((f) => (
          <FileCard key={f.uri} f={f} onClick={() => openWith([f])} />
        ))}
      </div>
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
  const rows = useRef<HTMLUListElement>(null);
  useFlip(rows, docs.map((d) => d.id).join());
  const open = (d: DocMeta) => void navigate({ to: "/tool/$id", params: { id: d.tool }, search: { doc: d.id } });
  const remove = async (d: DocMeta) => {
    if (await confirmBox(`Delete “${d.title}”?`, "It can't be brought back.", "Delete")) {
      await db.docDelete(d.id);
      setTick((t) => t + 1);
    }
  };
  if (PC && docs.length)
    return (
      <>
        <h2 className="divider">Made here</h2>
        <ul ref={rows} className="cardrows">
          {docs.map((d) => (
            <li key={d.id} className="pinrow">
              <ListRow
                icon={lookOf(byId.get(d.tool)!).icon}
                tint={hue(byId.get(d.tool)!.category)}
                title={d.title}
                sub={`${byId.get(d.tool)!.name} · ${relTime(d.updated)}`}
                onClick={() => open(d)}
              />
              <IconButton icon="trash" size={20} label={`Delete ${d.title}`} onClick={() => void remove(d)} />
            </li>
          ))}
        </ul>
        {PC && <OpenedFiles />}
      </>
    );
  return (
    <>
      <Card>
        {list && !docs.length ? (
          <Empty icon="folder" title="Nothing made yet">
            Notes, boards, diagrams and designs you make in studios show up here
          </Empty>
        ) : (
          <List>
            {docs.map((d) => (
              <li key={d.id} style={{ display: "flex", alignItems: "center" }}>
                <button
                  type="button"
                  className="row"
                  style={{ flex: 1, textAlign: "left", padding: "12px 16px" }}
                  onClick={() => open(d)}
                >
                  <strong>{d.title}</strong>
                  <br />
                  <span className="s">
                    {byId.get(d.tool)!.name} · {relTime(d.updated)}
                  </span>
                </button>
                <Button aria-label={`Delete ${d.title}`} onClick={() => void remove(d)}>
                  Delete
                </Button>
              </li>
            ))}
          </List>
        )}
      </Card>
      {PC && <OpenedFiles />}
    </>
  );
}

// ---------- Settings ----------
export function Settings() {
  const { theme, setTheme, grouping, setGrouping: setGroupingPref, recents, pins, clearRecents, resetPins } = useApp();
  const rec = recents.length;
  return (
    <>
      <AppBar>
        <h1 className="big">Settings</h1>
      </AppBar>
      <main className="main screen set-main">
        <Section title="Appearance">
          <Card>
            <div className="setrow">
              {PC && <Icon name="moon" size={20} />}
              <span id="set-theme">Theme</span>
              <Segmented<ThemePref>
                labelledBy="set-theme"
                value={theme}
                choices={[
                  ["light", "Light"],
                  ["dark", "Dark"],
                  ["system", "System"],
                ]}
                onChange={setTheme}
              />
            </div>
            <div className="setrow">
              {PC && <Icon name="hash" size={20} />}
              <span id="set-num">Number format</span>
              <Segmented<Grouping>
                labelledBy="set-num"
                value={grouping}
                choices={[
                  ["auto", "Auto"],
                  ["intl", "1,234,567"],
                  ["in", "12,34,567"],
                ]}
                onChange={setGroupingPref}
              />
            </div>
          </Card>
        </Section>
        <Section
          title="Privacy and storage"
          right={
            <span className="pill ok">
              <Icon name="shieldok" size={14} />
              100% on this device
            </span>
          }
        >
          <Card>
            <List>
              <li>
                <ListRow
                  icon="history"
                  title="Clear recent"
                  sub={
                    rec
                      ? `${rec} tool${rec > 1 ? "s" : ""}${PC ? ", and the list of files you opened" : ""}`
                      : "Nothing to clear"
                  }
                  disabled={!rec}
                  chev
                  onClick={() => clearRecentAsk(rec, clearRecents)}
                />
              </li>
              <li>
                <ListRow
                  icon="star"
                  title="Reset pinned tools"
                  sub={`${pins.length} pinned`}
                  chev
                  onClick={async () => {
                    if (await confirmBox("Reset pinned tools?", "Your pins go back to the 8 starter tools.", "Reset")) {
                      await resetPins();
                      toast("Pins reset");
                    }
                  }}
                />
              </li>
              <BackupRows />
              {adPrivacy.required() && (
                <li>
                  <ListRow
                    icon="shieldok"
                    title="Privacy choices"
                    sub="Your consent for ads"
                    chev
                    onClick={adPrivacy.show}
                  />
                </li>
              )}
            </List>
          </Card>
        </Section>
        {PLATFORM === "windows" && PcSettings && (
          <Suspense>
            <PcSettings />
          </Suspense>
        )}
        <Section title="About Toolbench">
          <Card>
            <div className="kv">
              <span>Version</span>
              <span className="num">{__APP_VERSION__}</span>
            </div>
            <div className="kv">
              <span>Work offline</span>
              <span className="num">
                {fmtInt(OFFLINE)} of {TOTAL} tools
              </span>
            </div>
            <div className="kv">
              <span>Files uploaded</span>
              <span>None, everything stays here</span>
            </div>
            {/* On Windows the notices are a text file beside the app (tools/build-windows.mjs). */}
            {!PC && (
              <List>
                <li>
                  <LicencesRow />
                </li>
              </List>
            )}
          </Card>
        </Section>
      </main>
    </>
  );
}
