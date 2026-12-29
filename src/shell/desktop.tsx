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
import { Link, useLocation, useNavigate, useBlocker } from "@tanstack/react-router";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { create } from "zustand";
import { byId, DESC, groups, hereTools, hue, loadKeywords, metaOf, ORDER, PLATFORM } from "../core/catalog";
import { typed, type PickedFile } from "../core/files";
import { fmtInt, relTime } from "../core/format";
import { db, type DocMeta } from "../core/db";
import { bytesBody, inTauri } from "../core/ipc";
import { pageBox } from "../core/page";
import { search } from "../core/search";
import { useApp, type ThemePref } from "../core/store";
import { stillHere, unsaved } from "../core/unsaved";
import { useHandoff } from "../core/pipeline";
import type { CatalogTool, Category } from "../core/types";
import { Icon } from "../design/Icon";
import { CAT_ICON, type IconName } from "../design/icons";
import { lookOf } from "../design/toolIcon";
import { confirmBox, toast } from "../ui/feedback";
import { Button, dropClick, Empty, IconBadge, Papers, Segmented } from "../ui/kit";
import { useFlip, useGlide, useHeld } from "../ui/motion";
import { Mark, useBack } from "./frame";
import { openFolderHere, openHere } from "./opener";
import { FileCard, useRecentFiles } from "../ui/pcStart";
import { openWith, pickAndOpen, useOpenWith } from "./openWith";
import { give, KeysSheet, OpenSheet, useKeysSheet } from "./desktopSheets";
import "../ui/pc.css";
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
  type Job = { tool: string; files: Omit<PickedFile, "mime">[]; folder?: string };
  const job = await invoke<Job | null>("take_tool").catch(() => null);
  if (job) give(open, job.tool, typed(job.files), job.folder ? [job.folder] : undefined);
}

const isNight = (theme: ThemePref) =>
  theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);

/** The page's size, kept for the next time. */
const ZOOM_KEY = "tb.zoom";
const zoomNow = () => Number(localStorage.getItem(ZOOM_KEY)) || 1;
export const ZOOMS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
/** The next size up or down from `now`. */
export const zoomStep = (now: number, up: boolean) =>
  (up ? ZOOMS.find((z) => z > now + 0.01) : ZOOMS.filter((z) => z < now - 0.01).at(-1)) ?? now;
function zoomTo(to: number) {
  localStorage.setItem(ZOOM_KEY, String(to));
  void invoke("zoom", { to }).catch(() => {});
  toast(`Page size ${Math.round(to * 100)}%`);
}
const showKeys = () => useKeysSheet.setState({ open: true });
const fullScreen = () =>
  void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(
    () => {},
  );

/** The plain listen() would also hear what is meant for the other windows, such as files dropped on a small one. */
const listen: ReturnType<typeof getCurrentWebviewWindow>["listen"] = (event, handler) =>
  getCurrentWebviewWindow().listen(event, handler);

/** Asks before work is lost; true when it may go. */
const mayLose = (quit: string) =>
  unsaved(false) === "work"
    ? confirmBox(
        `Stop and ${quit}?`,
        "Toolbench is still working. Closing now stops it, and the result is lost.",
        `Stop and ${quit}`,
      )
    : confirmBox(
        `${quit === "quit" ? "Quit" : "Close"} without saving?`,
        "Something you made here isn't saved yet.",
        "Don't save",
      );

/** The window's close button, or Quit in the tray, while something would be lost (src-tauri/src/shell.rs). */
async function closing(quit: boolean) {
  if (unsaved(false) && !(await mayLose(quit ? "quit" : "close"))) return stillHere();
  if (quit) await invoke("quit_app");
  else await getCurrentWindow().destroy();
}

type Arrived = { files: Omit<PickedFile, "mime">[]; folders: string[] };

/** Files copied in Explorer, or a picture copied anywhere (a screenshot), open as if they were dropped. */
async function paste(e: ClipboardEvent) {
  if (e.defaultPrevented || !e.clipboardData || document.querySelector("dialog[open]")) return;
  const el = e.target as HTMLElement;
  const types = [...e.clipboardData.types];
  const typing = el.closest?.("input, textarea");
  // Text always goes where the cursor is, also when a picture of it comes along (cells copied in Excel).
  if (el.isContentEditable || !types.includes("Files") || (typing && types.some((t) => t.startsWith("text/")))) return;
  e.preventDefault();
  // Read before anything is waited for: the event's data is gone afterwards.
  const picture = [...e.clipboardData.items].find((i) => i.type.startsWith("image/"))?.getAsFile();
  try {
    const got = await invoke<Arrived>("paste_files");
    if (got.files.length || got.folders.length) arrive(typed(got.files), got.folders);
    else if (picture)
      arrive(
        typed(await invoke<Arrived["files"]>("paste_picture", bytesBody(new Uint8Array(await picture.arrayBuffer())))),
      );
  } catch (x) {
    toast("Couldn't paste that", String(x));
  }
}

export default function Desktop({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const open = useRef((id: string) => void navigate({ to: "/tool/$id", params: { id } }));
  useBlocker({
    enableBeforeUnload: false,
    shouldBlockFn: async ({ current, next }) => {
      if (current.pathname === next.pathname || !unsaved(true)) return false;
      if (await confirmBox("Leave without saving?", "What you made here isn't saved and will be lost.", "Leave"))
        return false;
      // Files on their way to the other tool aren't kept for a later visit.
      useHandoff.setState({ pending: null });
      return true;
    },
  });
  const theme = useApp((s) => s.theme);
  const ready = useApp((s) => s.ready);
  useEffect(() => {
    document.documentElement.classList.add("desktop", "pc");
    if (inTauri() && zoomNow() !== 1) void invoke("zoom", { to: zoomNow() }).catch(() => {});
  }, []);
  useEffect(() => {
    // The title bar follows the app's theme; null follows Windows.
    if (inTauri() && ready)
      getCurrentWindow()
        .setTheme(theme === "system" ? null : theme)
        .catch(() => {});
  }, [theme, ready]);
  useEffect(() => {
    if (!inTauri()) return;
    // Dropped on the window, or opened with Toolbench while it runs (src-tauri/src/shell.rs). Dropped folders come
    // first, then the files, with those directly in the folders among them.
    let folders: string[] = [];
    const off = [
      listen<string[]>("folders", (e) => void (folders = e.payload)),
      listen<Omit<PickedFile, "mime">[]>("files", (e) => {
        arrive(typed(e.payload), folders);
        folders = [];
      }),
      // From Explorer the file may have nothing to do with the tool that is open, so the list is always shown.
      listen<Omit<PickedFile, "mime">[]>("opened", (e) => offer(typed(e.payload))),
      listen("palette", openPalette),
      listen<boolean>("closing", (e) => void closing(e.payload)),
      listen("tool", () => void takeTool(open.current)),
    ];
    void takeTool(open.current);
    return () => off.forEach((p) => void p.then((f) => f()));
  }, []);
  useEffect(() => {
    const pasted = (e: ClipboardEvent) => void paste(e);
    const keys = (e: KeyboardEvent) => shortcuts(e, () => void navigate({ to: "/settings" }));
    addEventListener("keydown", keys);
    if (inTauri()) addEventListener("paste", pasted);
    return () => {
      removeEventListener("keydown", keys);
      removeEventListener("paste", pasted);
    };
  }, [navigate]);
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
      <OpenSheet />
      <KeysSheet />
      <DropCover />
    </div>
  );
}

const offer = (files: PickedFile[], folders?: string[]) => useOpenWith.setState({ files, folders });

/** Files and folders go to the open tool, or to the "Open with" list when no tool on screen takes them. */
function arrive(files: PickedFile[], folders: string[] = []) {
  if (!(files.length || folders.length) || document.querySelector("dialog[open]")) return;
  const inTool = location.hash.startsWith("#/tool/");
  if (inTool && folders.length && openFolderHere(folders)) return;
  if (!(inTool && files.length && openHere(files))) offer(files, folders);
}

function shortcuts(e: KeyboardEvent, settings: () => void) {
  // The browser's reload would throw away the open file and its settings.
  if (!import.meta.env.DEV && (e.key === "F5" || (e.ctrlKey && e.code === "KeyR"))) return e.preventDefault();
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
  else if (ctrl && key === "s")
    [...document.querySelectorAll<HTMLButtonElement>(".dk-page .ink:not(:disabled)")]
      .filter((b) => /^Save(?! as| in|d)/.test(b.textContent.trim()))
      .at(-1)
      ?.click();
  else if (ctrl && key === ",") settings();
  else if (key === "f1") showKeys();
  else if (key === "f11") fullScreen();
  else if (e.ctrlKey && !e.altKey && (key === "+" || key === "=")) zoomTo(zoomStep(zoomNow(), true));
  else if (ctrl && key === "-") zoomTo(zoomStep(zoomNow(), false));
  else if (ctrl && key === "0") zoomTo(1);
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
        <Mark />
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
  const box = useRef<HTMLElement>(null);
  useGlide(box, "[data-on], .grp-link.on", `${path} ${tab} ${here}`);
  // The group being read stays in sight in a long sidebar, unless the mouse is busy there.
  useEffect(() => {
    if (here && !box.current?.matches(":hover"))
      box.current?.querySelector(".grp-link.on")?.scrollIntoView({ block: "nearest" });
  }, [here]);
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
      ref={box}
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
              <span className="grp-i">
                <IconBadge icon={CAT_ICON[g] ?? "file"} tint={hue(g)} size={16} />
              </span>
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
  const night = isNight(theme);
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
      {tool?.online && (
        <span className="status">
          <i aria-hidden="true" />
          <span>Needs internet</span>
        </span>
      )}
      <button
        type="button"
        className="iconbtn"
        aria-label={night ? "Switch to light theme" : "Switch to dark theme"}
        title={night ? "Light theme" : "Dark theme"}
        onClick={() => void setTheme(night ? "light" : "dark")}
      >
        <Icon name={night ? "sun" : "moon"} />
      </button>
      <button
        type="button"
        className="coffee"
        aria-label="Buy me a coffee"
        title="Buy me a coffee (opens in your browser)"
        onClick={() => void invoke("open_coffee").catch((x) => toast("Couldn't open your browser", String(x)))}
      >
        <Icon name={"cup" as IconName} size={18} />
        <span>Buy me a coffee</span>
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
  const shown = useHeld(open, open);
  return (
    <dialog
      ref={ref}
      className="palette"
      aria-label="Find a tool"
      onClose={close}
      onClick={(e) => e.target === ref.current && close()}
    >
      {shown && <PaletteBody close={close} />}
    </dialog>
  );
}

interface Row {
  key: string;
  icon: IconName;
  /** A tool's group colour, behind its icon. */
  tint?: string;
  name: string;
  tag: ReactNode;
  run(): void;
}

/** `name` in parts, each with whether it is among the words typed. */
export function marks(name: string, words: string[]): [text: string, hit: boolean][] {
  const low = name.toLowerCase();
  const hit = Array<boolean>(name.length).fill(false);
  for (const w of words)
    for (let i = low.indexOf(w); w && i >= 0; i = low.indexOf(w, i + w.length)) hit.fill(true, i, i + w.length);
  const out: [string, boolean][] = [];
  for (const [i, c] of [...name.split("")].entries())
    if (out.length && out.at(-1)![1] === hit[i]) out.at(-1)![0] += c;
    else out.push([c, !!hit[i]]);
  return out;
}

function PaletteBody({ close }: { close(): void }) {
  const navigate = useNavigate();
  const goTo = useGoTo();
  const { pins, recents, theme, setTheme } = useApp();
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const [, setKw] = useState(false);
  const [docs, setDocs] = useState<DocMeta[]>([]);
  const id = useId();
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    void loadKeywords().then(() => setKw(true));
    void db.docList(null).then(setDocs, () => {});
  }, []);
  const dq = useDeferredValue(q).trim();

  const tool = (t: CatalogTool): Row => ({
    key: t.id,
    icon: lookOf(t).icon,
    tint: hue(t.category),
    name: t.name,
    tag: t.category,
    run: () => void navigate({ to: "/tool/$id", params: { id: t.id } }),
  });
  const known = (ids: string[]) => ids.flatMap((x) => byId.get(x) ?? []);
  const night = isNight(theme);
  const does = (icon: IconName, name: string, keys: string, run: () => void): Row => ({
    key: "do:" + name,
    icon,
    name,
    tag: keys && <Keys k={keys} />,
    run,
  });
  const actions: Row[] = [
    does("folder", "Open files", "Ctrl+O", () => void pickAndOpen()),
    does("gear", "Settings", "Ctrl+,", () => void navigate({ to: "/settings" })),
    does(
      night ? "sun" : "moon",
      night ? "Light theme" : "Dark theme",
      "",
      () => void setTheme(night ? "light" : "dark"),
    ),
    does("sidebar", "Sidebar names on or off", "Ctrl+B", toggleSide),
    does("resize", "Full screen", "F11", fullScreen),
    does("zoom", "Normal page size", "Ctrl+0", () => zoomTo(1)),
    does("book", "Keyboard shortcuts", "F1", showKeys),
    ...NAV.map(([label, icon, tab]) => does(icon, label, "", () => void navigate({ to: "/library", search: { tab } }))),
    ...ORDER.map((g): Row => ({
      key: "g:" + g,
      icon: CAT_ICON[g] ?? "file",
      name: g,
      tag: `${inGroup(g).length} tools`,
      run: () => goTo(sectionId(g)),
    })),
  ];
  const words = dq.toLowerCase().split(/\s+/).filter(Boolean);
  const has = (name: string) => words.every((w) => name.toLowerCase().includes(w));
  const sections: [string, Row[]][] = dq
    ? [
        ["Tools", search(hereTools, dq, 40).map(tool)],
        ["Pages and actions", actions.filter((r) => has(r.name))],
        [
          "Your files",
          docs
            .filter((d) => byId.has(d.tool) && has(d.title))
            .slice(0, 8)
            .map((d) => ({
              ...tool(byId.get(d.tool)!),
              key: "doc:" + d.id,
              name: d.title,
              tag: byId.get(d.tool)!.name,
              run: () => void navigate({ to: "/tool/$id", params: { id: d.tool }, search: { doc: d.id } }),
            })),
        ],
      ]
    : [
        [
          "Recent",
          known(recents.map((r) => r.id))
            .slice(0, 6)
            .map(tool),
        ],
        ["Pinned", known(pins.filter((p) => !recents.slice(0, 6).some((r) => r.id === p))).map(tool)],
        ["Pages and actions", actions.slice(0, 7)],
      ];
  // What starts with the words typed comes before tools that only contain them ("set" is Settings).
  if (dq && sections[1]![1].some((r) => r.name.toLowerCase().startsWith(dq.toLowerCase())) && dq.length > 2)
    sections.unshift(...sections.splice(1, 1));
  const shown = sections.flatMap(([, rows]) => rows);
  const i = Math.min(at, shown.length - 1);
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [i]);
  const go = (r: Row | undefined) => {
    if (!r) return;
    close();
    r.run();
  };
  let n = -1;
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
          aria-label="Search tools, pages and your files"
          placeholder={`Search ${TOTAL} tools, pages and your files`}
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
      <ul ref={list} className="pal-list" id={id} role="listbox" aria-label="Results">
        {sections.map(
          ([title, rows]) =>
            rows.length > 0 && (
              <li key={title} role="presentation">
                <p className="pal-label" id={`${id}-${title}`}>
                  {title}
                </p>
                <ul role="group" aria-labelledby={`${id}-${title}`}>
                  {rows.map((r) => {
                    const k = ++n;
                    return (
                      <li
                        key={r.key}
                        id={`${id}-${k}`}
                        role="option"
                        aria-selected={k === i}
                        onMouseMove={() => setAt(k)}
                        onClick={() => go(r)}
                      >
                        {r.tint ? (
                          <IconBadge icon={r.icon} tint={r.tint} size={18} />
                        ) : (
                          <span className="pal-i">
                            <Icon name={r.icon} size={18} />
                          </span>
                        )}
                        <span className="pal-n">
                          {marks(r.name, words).map(([s, hit], x) => (hit ? <mark key={x}>{s}</mark> : s))}
                        </span>
                        <span className="g">{r.tag}</span>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ),
        )}
      </ul>
      {!shown.length && (
        <p className="pal-empty">
          <span className="empty-art" aria-hidden="true">
            <Icon name="search" size={24} />
          </span>
          Nothing matches “{dq}”. Try a shorter word, like “pdf” or “resize”.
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
            {shown.length} result{shown.length === 1 ? "" : "s"}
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
      listen<{ paths: string[] }>("tauri://drag-enter", (e) => {
        // A dialog takes no files, so nothing says it would.
        if (!document.querySelector("dialog[open]")) setN(e.payload.paths.length);
      }),
      listen("tauri://drag-leave", () => setN(0)),
      listen("tauri://drag-drop", () => setN(0)),
    ];
    return () => off.forEach((p) => void p.then((f) => f()));
  }, []);
  const shown = useHeld(n > 0, n);
  if (!shown) return null;
  const tool = path.startsWith("/tool/") ? byId.get(path.slice(6)) : undefined;
  return (
    <div className="dropcover" role="status" data-off={!n || undefined}>
      <div className="drop over">
        <Papers />
        <h2>{shown === 1 ? "Drop the file" : `Drop ${shown} files`}</h2>
        <p>{tool ? `to open here in ${tool.name}` : "to see the tools that open it"}</p>
      </div>
    </div>
  );
}

// ---------- Home ----------
const KINDS = ["Photos", "PDF", "Spreadsheets", "JSON", "Audio", "Video", "ZIP and RAR", "Text"];

/** Home's entrance plays once, when the app starts. */
let greeted = false;

export function DesktopHome() {
  const { recents, pins, pipelines, togglePin } = useApp();
  const navigate = useNavigate();
  const goTo = useGoTo();
  const jump = useSpot((s) => s.jump);
  const tools = useRef<HTMLElement>(null);
  const cols = useCols(tools);
  const open = (id: string) => void navigate({ to: "/tool/$id", params: { id } });
  const pinned = pins.filter((id) => byId.has(id)).slice(0, 8);
  const rec = recents.filter((r) => byId.has(r.id)).slice(0, 5);
  const files = useRecentFiles([], 6);
  const [first] = useState(() => !greeted);
  const pinList = useRef<HTMLUListElement>(null);
  useFlip(pinList, pinned.join());
  useEffect(() => {
    greeted = true;
  }, []);
  const pin = async (t: CatalogTool) => toast((await togglePin(t.id)) ? "Pinned" : "Unpinned", t.name);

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
    <main className="dk-home screen" data-first={first || undefined}>
      <section className="hero" aria-labelledby="home-h">
        <div className="hero-text">
          <h1 id="home-h">
            <span className="num">{TOTAL}</span> everyday tools, right on <span className="marked">this PC</span>
          </h1>
          <p className="lede">
            Your files stay on your own machine, and {OFFLINE} of the tools need no internet at all.
          </p>
          <div className="actions">
            <Button icon="search" onClick={openPalette}>
              Find a tool <Keys k="Ctrl+K" />
            </Button>
            <Button icon="grid" onClick={() => goTo("tools")}>
              Browse all
            </Button>
          </div>
        </div>
        <div className="drop home-drop" onClick={dropClick}>
          <Papers />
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
            <span className="hand">nothing leaves this PC</span>
          </div>
        </div>
        <section className="blk home-pins" aria-labelledby="pins-h">
          <div className="blk-h">
            <h2 id="pins-h">Pinned</h2>
            <Link to="/library" search={{ tab: "pinned" }}>
              Edit
            </Link>
          </div>
          {pinned.length ? (
            <ul ref={pinList} className="ptiles">
              {pinned.map((id) => {
                const t = byId.get(id)!;
                return (
                  <li key={id}>
                    <button type="button" className="ptile" onClick={() => open(id)}>
                      <IconBadge icon={lookOf(t).icon} tint={hue(t.category)} size={26} />
                      <span>{t.name}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty icon="star" title="Nothing pinned yet">
              Point at any tool below and click its star to keep it here.
            </Empty>
          )}
        </section>
      </section>
      <div className="home-row" aria-label="Pick up again" role="group">
        <section className="blk" aria-labelledby="rec-h">
          <div className="blk-h">
            <h2 id="rec-h">Recent tools</h2>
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
            <Empty icon="clock" title="No tools opened yet">
              The last ones you used wait here.
            </Empty>
          )}
        </section>
        <section className="blk" aria-labelledby="files-h">
          <div className="blk-h">
            <h2 id="files-h">Recent files</h2>
          </div>
          {files.length ? (
            <div className="fcards">
              {files.map((f) => (
                <FileCard key={f.uri} f={f} onClick={() => openWith([f])} />
              ))}
            </div>
          ) : (
            <Empty icon="folder" title="No files opened yet">
              Open one, and it is a click away next time.
            </Empty>
          )}
        </section>
        <section className="blk" aria-labelledby="pipe-h">
          <div className="blk-h">
            <h2 id="pipe-h">Pipelines</h2>
          </div>
          {pipelines.length ? (
            <ul>
              {pipelines.slice(0, 5).map((p) => (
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
            <Empty icon="flow" title="No pipelines yet">
              Send a result to the same next tool twice and the pair is kept here.
            </Empty>
          )}
        </section>
      </div>
      <section id="tools" ref={tools} aria-labelledby="tools-h">
        <div className="tools-h">
          <h2 id="tools-h">All tools</h2>
          <p className="num">
            {TOTAL} tools in {ORDER.length} groups
          </p>
        </div>
        {ORDER.map((g) => (
          <GroupBlock key={g} g={g} cols={cols} open={open} pins={pins} pin={pin} />
        ))}
      </section>
    </main>
  );
}

const SideRow = ({ t, when, onClick }: { t: CatalogTool; when?: string; onClick(): void }) => (
  <button type="button" className="srow" onClick={onClick}>
    <IconBadge icon={lookOf(t).icon} tint={hue(t.category)} size={18} />
    <span className="t">{t.name}</span>
    {when && <span className="w">{when}</span>}
  </button>
);

/** How many columns of tools fit; three full rows show, or more rows when the window is narrow. */
function useCols(ref: RefObject<HTMLElement | null>) {
  const [cols, setCols] = useState(4);
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setCols(Math.max(1, Math.floor(e!.contentRect.width / 280))));
    ro.observe(ref.current!);
    return () => ro.disconnect();
  }, [ref]);
  return cols;
}

function GroupBlock({
  g,
  cols,
  open,
  pins,
  pin,
}: {
  g: Category;
  cols: number;
  open(id: string): void;
  pins: string[];
  pin(t: CatalogTool): void;
}) {
  const list = inGroup(g);
  const first = cols * Math.max(3, Math.ceil(12 / cols));
  return (
    <section className="grp" id={sectionId(g)} aria-labelledby={sectionId(g) + "-h"}>
      <div className="grp-h">
        <IconBadge icon={CAT_ICON[g] ?? "file"} tint={hue(g)} size={26} />
        <h3 id={sectionId(g) + "-h"}>{g}</h3>
        <span className="c">{list.length}</span>
        <p>{DESC[g]}</p>
        {list.length > first && (
          <Link to="/group/$name" params={{ name: g }} className="all">
            Show all {list.length}
            <Icon name="chev" size={14} />
          </Link>
        )}
      </div>
      <ul className="tgrid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {list.slice(0, first).map((t) => (
          <li key={t.id}>
            <button type="button" className="tcell" onClick={() => open(t.id)}>
              <IconBadge icon={lookOf(t).icon} tint={hue(t.category)} />
              <span className="tn">{t.name}</span>
              {metaOf(t) && <span className="tm">{metaOf(t)}</span>}
            </button>
            {/* The keyboard has the same star on the tool's page, so Tab doesn't stop twice at every tool. */}
            <button
              type="button"
              className="tpin"
              tabIndex={-1}
              aria-label={`Pin ${t.name}`}
              aria-pressed={pins.includes(t.id)}
              title={pins.includes(t.id) ? "Unpin" : "Pin"}
              onClick={() => pin(t)}
            >
              <Icon name="star" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------- beside a tool ----------
const wordsOf = (t: CatalogTool) => new Set(t.name.toLowerCase().match(/[a-z]{3,}/g));

/** One line under a tool: the closest of its group's other tools, and the way to all of them. */
export function ToolAside({ t }: { t: CatalogTool }) {
  const navigate = useNavigate();
  const mine = wordsOf(t);
  const near = (x: CatalogTool) => [...wordsOf(x)].filter((w) => mine.has(w)).length;
  const more = inGroup(t.category)
    .filter((x) => x.id !== t.id)
    .map((x) => [near(x), x] as const)
    .sort((a, b) => b[0] - a[0])
    .slice(0, 6)
    .map(([, x]) => x);
  return (
    <aside className="others" aria-label="Other tools">
      <h2>Related</h2>
      <ul>
        {more.map((x) => (
          <li key={x.id}>
            <SideRow t={x} onClick={() => void navigate({ to: "/tool/$id", params: { id: x.id } })} />
          </li>
        ))}
      </ul>
      <Link to="/group/$name" params={{ name: t.category }}>
        All {t.category}
      </Link>
    </aside>
  );
}

// ---------- Settings: this PC ----------
interface Prefs {
  hotkey: string;
  close_to_tray: boolean;
  save_to: string;
  updates: boolean;
}
const OFF: Prefs = { hotkey: "", close_to_tray: false, save_to: "", updates: false };
type SaveTo = "" | "beside" | "pick";
const SAVE_TO: [SaveTo, string][] = [
  ["", "Downloads"],
  ["beside", "Next to the original"],
  ["pick", "A folder"],
];

/** The keys held down as Tauri names them ("Ctrl+Alt+T"); null until a letter, digit or F key joins a modifier. */
export function hotkeyOf(e: Pick<KeyboardEvent, "ctrlKey" | "altKey" | "shiftKey" | "code">): string | null {
  const m = /^(?:Key([A-Z])|Digit(\d)|(F\d{1,2})|(Space))$/.exec(e.code);
  const key = m && (m[1] ?? m[2] ?? m[3] ?? m[4]);
  // Shift alone would take a capital letter away from every other program, and Ctrl alone copy and paste.
  if (!key || !(e.ctrlKey || e.altKey)) return null;
  if (+e.ctrlKey + +e.altKey + +e.shiftKey < 2 && !(m[3] && key !== "F4")) return null;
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
  const saveTo = async (to: SaveTo) => {
    setMsg(null);
    await invoke("save_place", { to }).catch(say);
    load();
  };
  const place: SaveTo = p.save_to === "" || p.save_to === "beside" ? p.save_to : "pick";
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
          <Icon name="folder" size={20} />
          <span>
            Save files in
            <small>
              {place === "pick"
                ? `${p.save_to}. Downloads is used when that folder is gone`
                : place === "beside"
                  ? "Results go beside the file they came from; new ones go to Downloads"
                  : "“Save as” and “Save in” still ask each time"}
            </small>
          </span>
          <Segmented label="Save files in" value={place} choices={SAVE_TO} onChange={(v) => void saveTo(v)} />
        </div>
        <div className="setrow">
          <Icon name="search" size={20} />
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
          <Icon name="window" size={20} />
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
          <Icon name="grid" size={20} />
          <span>
            Keyboard shortcuts
            <small>Everything that has a key</small>
          </span>
          <Button onClick={showKeys}>Show</Button>
        </div>
        <div className="setrow">
          <Icon name="down" size={20} />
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
