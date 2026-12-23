// The Windows shell (DESIGN.md §4.1 and §12, prototypes/06-sketchbook): title bar, sidebar, top bar, palette, Home
// with every tool, files dropped anywhere, and the keyboard shortcuts. Loaded only on Windows; the phone never runs it.
import {
  useDeferredValue,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { create } from "zustand";
import { byId, DESC, groups, hereTools, hue, loadKeywords, metaOf, ORDER, PLATFORM } from "../core/catalog";
import { typed, type PickedFile } from "../core/files";
import { fmtInt, relTime } from "../core/format";
import { db } from "../core/db";
import { inTauri } from "../core/ipc";
import { pageBox } from "../core/page";
import { useHandoff } from "../core/pipeline";
import { search } from "../core/search";
import { useApp } from "../core/store";
import type { CatalogTool, Category } from "../core/types";
import { Icon } from "../design/Icon";
import { CAT_ICON, type IconName } from "../design/icons";
import { lookOf } from "../design/toolIcon";
import { Button, Dot, Papers } from "../ui/kit";
import { useBack } from "./frame";
import { openHere } from "./opener";
import { openWith, pickAndOpen } from "./openWith";
import "../ui/desktop.css";

const TOTAL = fmtInt(hereTools.length);
const OFFLINE = fmtInt(hereTools.filter((t) => !t.online).length);
const inGroup = (g: Category) => groups[g].filter((t) => t.platforms.includes(PLATFORM));
const sectionId = (g: Category) => "g-" + g.toLowerCase().replace(/[^a-z]+/g, "-");

/** Which group is in view on Home, and where Home should scroll when it opens. */
const useSpot = create<{ inView: Category | null; jump: string | null }>(() => ({ inView: null, jump: null }));
const usePalette = create<{ open: boolean }>(() => ({ open: false }));
const openPalette = () => usePalette.setState({ open: true });

/** The sidebar: its full form or icons only, as chosen; `over` while it lies over the page of a narrow window. */
const SIDE_KEY = "tb.side";
const NARROW = "(max-width: 1020px)";
const useSide = create<{ rail: boolean; over: boolean }>(() => ({
  rail: typeof localStorage !== "undefined" && localStorage.getItem(SIDE_KEY) === "rail",
  over: false,
}));
function toggleSide() {
  if (matchMedia(NARROW).matches) return useSide.setState((s) => ({ over: !s.over }));
  const rail = !useSide.getState().rail;
  useSide.setState({ rail, over: false });
  localStorage.setItem(SIDE_KEY, rail ? "rail" : "full");
}
const closeOver = () => useSide.getState().over && useSide.setState({ over: false });

function useNarrow() {
  return useSyncExternalStore(
    (f) => {
      const m = matchMedia(NARROW);
      m.addEventListener("change", f);
      return () => m.removeEventListener("change", f);
    },
    () => matchMedia(NARROW).matches,
  );
}

function useGoTo() {
  const navigate = useNavigate();
  return (id: string) => {
    useSpot.setState({ jump: id });
    void navigate({ to: "/" });
  };
}

const Keys = ({ k }: { k: string }) => (
  <>
    {k.split("+").map((x) => (
      <kbd key={x}>{x}</kbd>
    ))}
  </>
);

/** A tool chosen in Explorer's right-click menu, with its files (src-tauri/src/quick.rs). */
async function takeTool(open: (id: string) => void) {
  const job = await invoke<{ tool: string; files: Omit<PickedFile, "mime">[] } | null>("take_tool").catch(() => null);
  if (!job) return;
  const files = typed(job.files);
  // Already on that tool's screen: it takes them as if they were dropped.
  if (location.hash === `#/tool/${job.tool}` && openHere(files)) return;
  useHandoff.setState({ pending: { to: job.tool, io: "file[]", value: files } });
  open(job.tool);
}

export default function Desktop({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const open = useRef((id: string) => void navigate({ to: "/tool/$id", params: { id } }));
  const theme = useApp((s) => s.theme);
  useEffect(() => {
    document.documentElement.classList.add("desktop");
  }, []);
  useEffect(() => {
    // The title bar follows the app's theme; null follows Windows.
    if (inTauri())
      getCurrentWindow()
        .setTheme(theme === "system" ? null : theme)
        .catch(() => {});
  }, [theme]);
  useEffect(() => {
    if (!inTauri()) return;
    // Dropped on the window, or opened with Toolbench while it runs (src-tauri/src/shell.rs).
    const off = [
      listen<Omit<PickedFile, "mime">[]>("files", (e) => arrive(typed(e.payload))),
      // From Explorer the file may have nothing to do with the tool that is open, so the list is always shown.
      listen<Omit<PickedFile, "mime">[]>("opened", (e) => openWith(typed(e.payload))),
      listen("palette", openPalette),
      listen("tool", () => void takeTool(open.current)),
    ];
    void takeTool(open.current);
    return () => off.forEach((p) => void p.then((f) => f()));
  }, []);
  useEffect(() => {
    addEventListener("keydown", shortcuts);
    return () => removeEventListener("keydown", shortcuts);
  }, []);
  const narrow = useNarrow();
  const { rail, over } = useSide();
  const path = useLocation({ select: (l) => l.pathname });
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    closeOver();
    // So Page Down, Space and the arrows scroll the new page before anything on it is clicked.
    if (!document.activeElement || document.activeElement === document.body)
      page.current?.focus({ preventScroll: true });
  }, [path]);
  const side = narrow ? (over ? "over" : "rail") : rail ? "rail" : "full";
  return (
    <div className="dk" data-side={side}>
      <TitleBar />
      <Sidebar rail={side === "rail"} />
      {side === "over" && <div className="side-scrim" onClick={closeOver} />}
      <div className="dk-col">
        <TopBar open={side !== "rail"} />
        <div ref={page} className="dk-page" tabIndex={-1} data-scroll-restoration-id="page">
          {children}
        </div>
      </div>
      <Palette />
      <DropCover />
    </div>
  );
}

/** Files go to the open tool, or to the "Open with" list when no tool on screen takes them. */
function arrive(files: PickedFile[]) {
  if (!files.length || document.querySelector("dialog[open]")) return;
  if (!(location.hash.startsWith("#/tool/") && openHere(files))) openWith(files);
}

function shortcuts(e: KeyboardEvent) {
  // A tool that uses the keys itself (Ctrl K is "link" in the Markdown editor) comes first.
  if (e.defaultPrevented || document.querySelector("dialog[open]")) return;
  const typing = (e.target as HTMLElement).closest?.("input, textarea, [contenteditable]");
  const ctrl = e.ctrlKey && !e.altKey && !e.shiftKey;
  const key = e.key.toLowerCase();
  if ((ctrl && key === "k") || (key === "/" && !typing && !e.ctrlKey && !e.altKey && !onKeyTool())) openPalette();
  else if (ctrl && key === "o") {
    if (!(location.hash.startsWith("#/tool/") && openHere())) void pickAndOpen();
  } else if (ctrl && key === "b" && !(e.target as HTMLElement).isContentEditable) toggleSide();
  else if (key === "escape" && useSide.getState().over) closeOver();
  else if (ctrl && key === "enter")
    document.querySelector<HTMLButtonElement>(".actbar .ink.primary:not(:disabled)")?.click();
  else return;
  e.preventDefault();
}
/** Tools that read every key pressed keep "/" for themselves. */
const onKeyTool = () => /#\/tool\/(keyboard-inspector|typing-)/.test(location.hash);

// ---------- title bar ----------
type Look = { over: "min" | "max" | "close" | null; down: boolean };
/** The window's name and its three buttons. Moving the window is CSS (app-region), and a native window over the
    buttons (src-tauri/src/titlebar.rs) takes their clicks, so Windows offers its snap layouts on Maximise. */
function TitleBar() {
  const box = useRef<HTMLDivElement>(null);
  const [max, setMax] = useState(false);
  const [active, setActive] = useState(true);
  const [look, setLook] = useState<Look>({ over: null, down: false });
  useLayoutEffect(() => {
    if (!inTauri()) return;
    const w = getCurrentWindow();
    const place = () => {
      void w.isMaximized().then(setMax);
      const r = box.current!.getBoundingClientRect();
      const px = [r.left, r.top, r.width, r.height].map((v) => Math.round(v * devicePixelRatio));
      void invoke("caption_buttons", { rect: document.fullscreenElement ? null : px }).catch(() => {});
    };
    // Runs at once, and again when the styles arrive and give the buttons their size.
    const ro = new ResizeObserver(place);
    ro.observe(box.current!);
    addEventListener("resize", place);
    document.addEventListener("fullscreenchange", place);
    const off = [listen<Look>("caption", (e) => setLook(e.payload)), w.onFocusChanged((e) => setActive(e.payload))];
    return () => {
      ro.disconnect();
      removeEventListener("resize", place);
      document.removeEventListener("fullscreenchange", place);
      off.forEach((p) => void p.then((f) => f()));
    };
  }, []);
  // Screen readers press these; the mouse never reaches them.
  const button = (id: NonNullable<Look["over"]>, label: string, d: string, act: () => Promise<void>) => (
    <button
      type="button"
      tabIndex={-1}
      className={`cap ${id}`}
      aria-label={label}
      data-over={look.over === id || undefined}
      data-down={(look.over === id && look.down) || undefined}
      onClick={() => inTauri() && void act()}
    >
      <svg viewBox="0 0 10 10" aria-hidden="true">
        <path d={d} />
      </svg>
    </button>
  );
  return (
    <div className="tbar-win" data-tauri-drag-region data-idle={!active || undefined}>
      <span className="tbar-name" data-tauri-drag-region>
        Toolbench
      </span>
      <div ref={box} className="caps">
        {button("min", "Minimise", "M0 5h10", () => getCurrentWindow().minimize())}
        {button("max", max ? "Restore" : "Maximise", max ? "M.5 2.5h7v7h-7zM2.5 2.5v-2h7v7h-2" : "M.5.5h9v9h-9z", () =>
          getCurrentWindow().toggleMaximize(),
        )}
        {button("close", "Close", "M0 0l10 10M10 0L0 10", () => getCurrentWindow().close())}
      </div>
    </div>
  );
}

// ---------- sidebar ----------
const NAV: [label: string, icon: IconName, tab: "recent" | "pinned" | "pipelines" | "files"][] = [
  ["Recent", "clock", "recent"],
  ["Pinned", "star", "pinned"],
  ["Pipelines", "flow", "pipelines"],
  ["Your files", "folder", "files"],
];

function Sidebar({ rail }: { rail: boolean }) {
  const path = useLocation({ select: (l) => l.pathname });
  const tab = useLocation({ select: (l) => (l.search as { tab?: string }).tab ?? "recent" });
  const inView = useSpot((s) => s.inView);
  const goTo = useGoTo();
  const [tip, setTip] = useState<{ text: string; y: number } | null>(null);
  const here: Category | null =
    path === "/"
      ? inView
      : path.startsWith("/group/")
        ? (decodeURIComponent(path.slice(7)) as Category)
        : (byId.get(path.slice(6))?.category ?? null);
  // With icons only, the name of the one under the mouse or in focus shows beside it.
  const point = (e: { target: EventTarget }) => {
    const el = rail ? (e.target as HTMLElement).closest<HTMLElement>("[data-tip]") : null;
    const r = el?.getBoundingClientRect();
    setTip(r ? { text: el!.dataset.tip!, y: r.top + r.height / 2 } : null);
  };
  const focused = (e: { target: EventTarget }) => (e.target as HTMLElement).matches(":focus-visible") && point(e);
  const hide = () => setTip(null);
  return (
    <aside
      id="sidebar"
      className="side"
      aria-label="Sidebar"
      onMouseOver={point}
      onMouseLeave={hide}
      onFocus={focused}
      onBlur={hide}
      onClick={hide}
    >
      <div className="side-scroll" onScroll={hide}>
        <button
          type="button"
          className="searchbtn"
          data-tip="Search (Ctrl K)"
          onClick={openPalette}
          aria-label="Search"
          aria-keyshortcuts="Control+K"
        >
          <Icon name="search" />
          <span className="lbl">Search</span>
          <Keys k="Ctrl+K" />
        </button>
        <nav className="nav" aria-label="Main">
          <Link
            to="/"
            data-tip="Home"
            data-on={(path === "/" && !inView) || undefined}
            onClick={() => pageBox()?.scrollTo(0, 0)}
          >
            <Icon name="home" />
            <span>Home</span>
          </Link>
          <button
            type="button"
            data-tip="All tools"
            onClick={() => {
              closeOver();
              goTo("tools");
            }}
          >
            <Icon name="grid" />
            <span>All tools</span>
          </button>
          {NAV.map(([label, icon, t]) => (
            <Link
              key={label}
              to="/library"
              search={{ tab: t }}
              data-tip={label}
              data-on={(path === "/library" && tab === t) || undefined}
              onClick={closeOver}
            >
              <Icon name={icon} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
        <p className="side-label" id="grp-label">
          <span>Tools</span>
        </p>
        <nav className="groups" aria-labelledby="grp-label">
          {ORDER.map((g) => (
            <button
              key={g}
              type="button"
              className={g === here ? "grp-link on" : "grp-link"}
              aria-current={g === here ? "true" : undefined}
              data-tip={g}
              onClick={() => {
                closeOver();
                goTo(sectionId(g));
              }}
            >
              <span className="grp-i">{rail ? <Icon name={CAT_ICON[g] ?? "file"} /> : <Dot color={hue(g)} />}</span>
              <span className="grp-n">{g}</span>
              <span className="n">{inGroup(g).length}</span>
            </button>
          ))}
        </nav>
      </div>
      <nav className="nav side-foot" aria-label="App">
        <Link to="/settings" data-tip="Settings" data-on={path === "/settings" || undefined} onClick={closeOver}>
          <Icon name="gear" />
          <span>Settings</span>
        </Link>
      </nav>
      {rail && tip && (
        <span className="side-tip" aria-hidden="true" style={{ top: tip.y }}>
          {tip.text}
        </span>
      )}
    </aside>
  );
}

// ---------- top bar ----------
function TopBar({ open }: { open: boolean }) {
  const path = useLocation({ select: (l) => l.pathname });
  const back = useBack();
  const { theme, setTheme } = useApp();
  const tool = path.startsWith("/tool/") ? byId.get(path.slice(6)) : undefined;
  const group = tool?.category ?? (path.startsWith("/group/") ? (decodeURIComponent(path.slice(7)) as Category) : null);
  const page = { "/library": "Library", "/settings": "Settings", "/browse": "Browse", "/search": "Search" }[path];
  const night = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  return (
    <header className="top">
      <button
        type="button"
        className="iconbtn flat"
        aria-label={open ? "Hide the sidebar's names" : "Show the sidebar's names"}
        title={`${open ? "Icons only" : "Show names"} (Ctrl + B)`}
        aria-expanded={open}
        aria-controls="sidebar"
        aria-keyshortcuts="Control+B"
        onClick={toggleSide}
      >
        <Icon name="sidebar" size={18} />
      </button>
      {path !== "/" && (
        <button type="button" className="iconbtn" aria-label="Back" title="Back (Alt + Left)" onClick={back}>
          <Icon name="back" />
        </button>
      )}
      <nav className="crumb" aria-label="Where you are">
        {path === "/" ? <span>Home</span> : <Link to="/">Home</Link>}
        {group &&
          (tool ? (
            <Link to="/group/$name" params={{ name: group }}>
              {group}
            </Link>
          ) : (
            <span aria-current="page">{group}</span>
          ))}
        {(tool || page) && <span aria-current="page">{tool?.name ?? page}</span>}
      </nav>
      <button type="button" className="hint" onClick={openPalette} aria-keyshortcuts="Control+K">
        <Keys k="Ctrl+K" />
        <span>Search {TOTAL} tools</span>
      </button>
      <span className="sp" />
      <span className="status" title={`${OFFLINE} of ${TOTAL} tools work without internet`}>
        <i aria-hidden="true" />
        <span>{tool?.online ? "Needs internet" : "Works offline"}</span>
      </span>
      <button
        type="button"
        className="iconbtn"
        aria-label={night ? "Switch to light theme" : "Switch to dark theme"}
        title={night ? "Light theme" : "Dark theme"}
        onClick={() => void setTheme(night ? "light" : "dark")}
      >
        <Icon name={night ? "sun" : "moon"} />
      </button>
    </header>
  );
}

// ---------- palette ----------
function Palette() {
  const open = usePalette((s) => s.open);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) ref.current?.showModal();
    else ref.current?.close();
  }, [open]);
  const close = () => usePalette.setState({ open: false });
  return (
    <dialog
      ref={ref}
      className="palette"
      aria-label="Find a tool"
      onClose={close}
      onClick={(e) => e.target === ref.current && close()}
    >
      {open && <PaletteBody close={close} />}
    </dialog>
  );
}

function PaletteBody({ close }: { close(): void }) {
  const navigate = useNavigate();
  const pins = useApp((s) => s.pins);
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const [, setKw] = useState(false);
  const id = useId();
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    void loadKeywords().then(() => setKw(true));
  }, []);
  const dq = useDeferredValue(q).trim();
  const shown: CatalogTool[] = dq ? search(hereTools, dq, 40) : pins.flatMap((p) => byId.get(p) ?? []);
  const i = Math.min(at, shown.length - 1);
  useEffect(() => {
    list.current?.children[i]?.scrollIntoView({ block: "nearest" });
  }, [i]);
  const go = (t: CatalogTool | undefined) => {
    if (!t) return;
    close();
    void navigate({ to: "/tool/$id", params: { id: t.id } });
  };
  return (
    <>
      <div className="pal-in">
        <Icon name="search" size={18} />
        <input
          autoFocus
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={id}
          aria-activedescendant={shown[i] ? `${id}-${i}` : undefined}
          aria-label="Search tools"
          placeholder={`Search ${TOTAL} tools`}
          autoComplete="off"
          spellCheck={false}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setAt(0);
          }}
          onKeyDown={(e) => {
            const n = shown.length;
            if (e.key === "ArrowDown") setAt((i + 1) % Math.max(1, n));
            else if (e.key === "ArrowUp") setAt((i - 1 + n) % Math.max(1, n));
            else if (e.key === "Enter") go(shown[i]);
            else return;
            e.preventDefault();
          }}
        />
        <kbd>Esc</kbd>
      </div>
      {!dq && shown.length > 0 && <p className="pal-label">Pinned</p>}
      <ul ref={list} className="pal-list" id={id} role="listbox" aria-label="Tools">
        {shown.map((t, n) => (
          <li
            key={t.id}
            id={`${id}-${n}`}
            role="option"
            aria-selected={n === i}
            onMouseMove={() => setAt(n)}
            onClick={() => go(t)}
          >
            <Icon name={lookOf(t).icon} />
            {t.name}
            <span className="g">{t.category}</span>
          </li>
        ))}
      </ul>
      {!shown.length && (
        <p className="pal-empty">
          {dq ? `No tool matches “${dq}”. Try a shorter word, like “pdf” or “resize”.` : "Type to find a tool."}
        </p>
      )}
      <div className="pal-foot" role="status">
        <span>
          <kbd>↑</kbd>
          <kbd>↓</kbd> move
        </span>
        <span>
          <kbd>Enter</kbd> open
        </span>
        {dq && (
          <span className="num">
            {shown.length === 40 ? "Top 40" : shown.length} result{shown.length === 1 ? "" : "s"}
          </span>
        )}
      </div>
    </>
  );
}

// ---------- files dragged over the window ----------
function DropCover() {
  const [n, setN] = useState(0);
  const path = useLocation({ select: (l) => l.pathname });
  useEffect(() => {
    if (!inTauri()) return;
    const off = [
      listen<{ paths: string[] }>("tauri://drag-enter", (e) => setN(e.payload.paths.length)),
      listen("tauri://drag-leave", () => setN(0)),
      listen("tauri://drag-drop", () => setN(0)),
    ];
    return () => off.forEach((p) => void p.then((f) => f()));
  }, []);
  if (!n) return null;
  const tool = path.startsWith("/tool/") ? byId.get(path.slice(6)) : undefined;
  return (
    <div className="dropcover" role="status">
      <div className="drop over">
        <Papers />
        <h2>{n === 1 ? "Drop the file" : `Drop ${n} files`}</h2>
        <p>{tool ? `to open here in ${tool.name}` : "to see the tools that open it"}</p>
      </div>
    </div>
  );
}

// ---------- Home ----------
const KINDS = ["Photos", "PDF", "Spreadsheets", "JSON", "Audio", "Video", "ZIP and RAR", "Text"];

export function DesktopHome() {
  const { recents, pins, pipelines } = useApp();
  const navigate = useNavigate();
  const goTo = useGoTo();
  const jump = useSpot((s) => s.jump);
  const tools = useRef<HTMLElement>(null);
  const cols = useCols(tools);
  const open = (id: string) => void navigate({ to: "/tool/$id", params: { id } });
  const pinned = pins.filter((id) => byId.has(id)).slice(0, 8);
  const rec = recents.filter((r) => byId.has(r.id)).slice(0, 5);

  useEffect(() => {
    if (!jump) return;
    // After the router has put the page at its top.
    const h = requestAnimationFrame(() => {
      document.getElementById(jump)?.scrollIntoView({ block: "start" });
      useSpot.setState({ jump: null });
    });
    return () => cancelAnimationFrame(h);
  }, [jump]);

  useEffect(() => {
    const spot = () => {
      let inView: Category | null = null;
      for (const g of ORDER)
        if ((document.getElementById(sectionId(g))?.getBoundingClientRect().top ?? Infinity) < 190) inView = g;
      if (inView !== useSpot.getState().inView) useSpot.setState({ inView });
    };
    spot();
    const box = pageBox();
    box?.addEventListener("scroll", spot, { passive: true });
    return () => {
      box?.removeEventListener("scroll", spot);
      useSpot.setState({ inView: null });
    };
  }, []);

  return (
    <main className="dk-home screen">
      <section className="hero" aria-labelledby="home-h">
        <div className="hero-text">
          <h1 id="home-h">
            <span className="num">{TOTAL}</span> everyday tools
            <span className="sub">
              right on <span className="marked">this PC</span>
            </span>
          </h1>
          <p className="lede">
            Compress photos, merge PDFs, clean up spreadsheets, format code and convert files. Everything runs on your
            own machine, and {OFFLINE} of the tools work with no internet at all.
          </p>
          <div className="actions">
            <Button variant="primary" icon="grid" onClick={() => goTo("tools")}>
              Browse all tools
            </Button>
            <Button icon="search" onClick={openPalette}>
              Find a tool <Keys k="Ctrl+K" />
            </Button>
          </div>
        </div>
        <div className="drop">
          <div className="drop-in">
            <div>
              <h2>Drop any file</h2>
              <p>See the tools that work on it</p>
              <ul className="kinds" aria-label="Files it knows">
                {KINDS.map((k) => (
                  <li key={k}>{k}</li>
                ))}
              </ul>
              <div className="btns">
                <Button variant="primary" icon="plus" onClick={() => void pickAndOpen()}>
                  Choose files
                </Button>
                <span className="or">
                  or press <Keys k="Ctrl+O" />
                </span>
              </div>
            </div>
            <Papers />
          </div>
          <span className="hand">nothing leaves this PC</span>
        </div>
        <aside className="hero-side" aria-label="Your tools">
          <div className="blk">
            <div className="blk-h">
              <h2>Pinned</h2>
              <Link to="/library" search={{ tab: "pinned" }}>
                Edit
              </Link>
            </div>
            {pinned.length ? (
              <ul className="pins">
                {pinned.map((id) => (
                  <li key={id}>
                    <SideRow t={byId.get(id)!} onClick={() => open(id)} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="blk-empty">Click the star on any tool to keep it here.</p>
            )}
          </div>
          <div className="blk">
            <div className="blk-h">
              <h2>Recent</h2>
              {rec.length > 0 && <Link to="/library">See all</Link>}
            </div>
            {rec.length ? (
              <ul>
                {rec.map((r) => (
                  <li key={r.id}>
                    <SideRow t={byId.get(r.id)!} when={relTime(r.at)} onClick={() => open(r.id)} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="blk-empty">Tools you open show up here.</p>
            )}
          </div>
          <div className="blk">
            <div className="blk-h">
              <h2>Pipelines</h2>
            </div>
            {pipelines.length ? (
              <ul>
                {pipelines.slice(0, 3).map((p) => (
                  <li key={p.id}>
                    <button type="button" className="chain" onClick={() => open(p.steps[0]!)}>
                      {p.steps.map((s, i) => (
                        <span key={s} style={{ display: "contents" }}>
                          {i > 0 && <Icon name="send" size={14} />}
                          <span>{byId.get(s)?.name ?? s}</span>
                        </span>
                      ))}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="blk-empty">Send a result to the same next tool twice and it is offered here.</p>
            )}
          </div>
        </aside>
      </section>
      <section id="tools" ref={tools} aria-labelledby="tools-h">
        <div className="tools-h">
          <h2 id="tools-h">All tools</h2>
          <p className="num">
            {TOTAL} tools in {ORDER.length} groups
          </p>
        </div>
        {ORDER.map((g) => (
          <GroupBlock key={g} g={g} cols={cols} open={open} />
        ))}
      </section>
    </main>
  );
}

const SideRow = ({ t, when, onClick }: { t: CatalogTool; when?: string; onClick(): void }) => (
  <button type="button" className="srow" onClick={onClick}>
    <Icon name={lookOf(t).icon} />
    <span className="t">{t.name}</span>
    {when && <span className="w">{when}</span>}
  </button>
);

/** How many columns of tools fit; three full rows show, or more rows when the window is narrow. */
function useCols(ref: RefObject<HTMLElement | null>) {
  const [cols, setCols] = useState(4);
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setCols(Math.max(1, Math.floor(e!.contentRect.width / 250))));
    ro.observe(ref.current!);
    return () => ro.disconnect();
  }, [ref]);
  return cols;
}

function GroupBlock({ g, cols, open }: { g: Category; cols: number; open(id: string): void }) {
  const list = inGroup(g);
  const first = cols * Math.max(3, Math.ceil(12 / cols));
  return (
    <section className="grp" id={sectionId(g)} aria-labelledby={sectionId(g) + "-h"}>
      <div className="grp-h">
        <Dot color={hue(g)} />
        <h3 id={sectionId(g) + "-h"}>{g}</h3>
        <span className="c">{list.length}</span>
        <p>{DESC[g]}</p>
        {list.length > first && (
          <Link to="/group/$name" params={{ name: g }} className="all">
            Show all {list.length}
          </Link>
        )}
      </div>
      <ul className="tgrid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {list.slice(0, first).map((t) => (
          <li key={t.id}>
            <button type="button" className="tcell" onClick={() => open(t.id)}>
              <span className="tn">{t.name}</span>
              {metaOf(t) && <span className="tm">{metaOf(t)}</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------- beside a tool ----------
const wordsOf = (t: CatalogTool) => new Set(t.name.toLowerCase().match(/[a-z]{3,}/g));

/** Fills the room a wide window leaves beside a tool: its group's other tools (closest names first), Pinned, Recent. */
export function ToolAside({ t }: { t: CatalogTool }) {
  const { pins, recents } = useApp();
  const navigate = useNavigate();
  const open = (id: string) => void navigate({ to: "/tool/$id", params: { id } });
  const mine = wordsOf(t);
  const near = (x: CatalogTool) => [...wordsOf(x)].filter((w) => mine.has(w)).length;
  const more = inGroup(t.category)
    .filter((x) => x.id !== t.id)
    .map((x) => [near(x), x] as const)
    .sort((a, b) => b[0] - a[0])
    .slice(0, 24)
    .map(([, x]) => x);
  const known = (ids: string[]) => ids.flatMap((id) => (id === t.id ? [] : (byId.get(id) ?? []))).slice(0, 8);
  const blocks: [string, CatalogTool[], ReactNode][] = [
    [
      `More in ${t.category}`,
      more,
      <Link key="all" to="/group/$name" params={{ name: t.category }}>
        Show all {inGroup(t.category).length}
      </Link>,
    ],
    ["Pinned", known(pins), null],
    ["Recent", known(recents.map((r) => r.id)), null],
  ];
  return (
    <aside className="beside" aria-label="Other tools">
      <div className="beside-in">
        {blocks.map(
          ([title, list, right]) =>
            list.length > 0 && (
              <section key={title} className="blk">
                <div className="blk-h">
                  <h2>{title}</h2>
                  {right}
                </div>
                <ul>
                  {list.map((x) => (
                    <li key={x.id}>
                      <SideRow t={x} onClick={() => open(x.id)} />
                    </li>
                  ))}
                </ul>
              </section>
            ),
        )}
      </div>
    </aside>
  );
}

// ---------- Settings: this PC ----------
interface Prefs {
  hotkey: string;
  close_to_tray: boolean;
  updates: boolean;
}
const OFF: Prefs = { hotkey: "", close_to_tray: false, updates: false };

/** The keys held down as Tauri names them ("Ctrl+Alt+T"); null until a letter, digit or F key joins a modifier. */
export function hotkeyOf(e: Pick<KeyboardEvent, "ctrlKey" | "altKey" | "shiftKey" | "code">): string | null {
  const m = /^(?:Key([A-Z])|Digit(\d)|(F\d{1,2})|(Space))$/.exec(e.code);
  const key = m && (m[1] ?? m[2] ?? m[3] ?? m[4]);
  // Shift alone would take a capital letter away from every other program.
  if (!key || !(e.ctrlKey || e.altKey)) return null;
  return [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", key].filter(Boolean).join("+");
}

export function PcSettings() {
  const [p, setP] = useState<Prefs>(OFF);
  const [catching, setCatching] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [update, setUpdate] = useState<{ version: string; notes: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => {
    if (inTauri()) void invoke<Prefs>("pc_prefs").then(setP);
  };
  useEffect(load, []);
  const say = (e: unknown) => setMsg(typeof e === "string" ? e : String((e as Error).message ?? e));
  const setKeys = async (keys: string) => {
    setCatching(false);
    setMsg(null);
    await invoke("set_hotkey", { keys }).catch(say);
    load();
  };
  const check = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const u = await invoke<typeof update>("update_check");
      setUpdate(u);
      if (!u) setMsg("You have the latest version.");
    } catch (e) {
      say(e);
    } finally {
      setBusy(false);
    }
  };
  const install = async () => {
    setBusy(true);
    setMsg("Downloading the update. Toolbench closes and opens again when it is ready.");
    await invoke("update_install").catch(say);
    setBusy(false);
  };
  return (
    <section className="sec">
      <div className="sec-h">
        <h2>This PC</h2>
      </div>
      <div className="card">
        <div className="setrow">
          <span>
            Find a tool from anywhere
            <small>Opens Toolbench and its search over any other program</small>
          </span>
          <div className="btnrow">
            <button
              type="button"
              className="hbtn"
              aria-label={`Shortcut: ${p.hotkey || "off"}. Click to change`}
              onClick={() => setCatching(true)}
              onBlur={() => setCatching(false)}
              onKeyDown={(e) => {
                if (!catching || e.key === "Tab") return;
                e.preventDefault();
                e.stopPropagation();
                if (e.key === "Escape") return setCatching(false);
                const keys = hotkeyOf(e.nativeEvent);
                if (keys) void setKeys(keys);
              }}
            >
              {catching ? "Press the new keys" : p.hotkey ? <Keys k={p.hotkey} /> : "Off"}
            </button>
            {p.hotkey && (
              <button type="button" className="hbtn" onClick={() => void setKeys("")}>
                Turn off
              </button>
            )}
          </div>
        </div>
        <label className="setrow">
          <span>
            Keep running when closed
            <small>The window closes to the icon beside the clock</small>
          </span>
          <input
            type="checkbox"
            checked={p.close_to_tray}
            onChange={async (e) => {
              const on = e.target.checked;
              setP({ ...p, close_to_tray: on });
              await db.setSetting("closeToTray", on ? "1" : "0");
            }}
          />
        </label>
        <div className="setrow">
          <span>
            Updates
            <small>
              {p.updates
                ? "Checked only when you ask"
                : "This build has no update address, so it can't look for new versions"}
            </small>
          </span>
          {update ? (
            <Button variant="primary" disabled={busy} onClick={() => void install()}>
              Install {update.version}
            </Button>
          ) : (
            <Button disabled={busy || !p.updates} onClick={() => void check()}>
              {busy ? "Checking…" : "Check for updates"}
            </Button>
          )}
        </div>
      </div>
      {update?.notes && <p className="about">{update.notes}</p>}
      {msg && (
        <p className="about" role="status">
          {msg}
        </p>
      )}
    </section>
  );
}
