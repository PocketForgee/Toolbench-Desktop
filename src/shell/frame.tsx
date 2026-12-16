// App frame: app bar, bottom navigation, action bar (DESIGN.md §4.2, 07-android/app.html).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useCanGoBack, useLocation, useRouter } from "@tanstack/react-router";
import { Icon } from "../design/Icon";
import type { IconName } from "../design/icons";
import { IconButton } from "../ui/kit";

export function Brand() {
  return (
    <span className="brand">
      <svg className="mark" viewBox="0 0 32 32" aria-hidden="true">
        <path
          d="M11 9V6.5c0-1 .8-1.6 1.7-1.6h6.6c1 0 1.7.7 1.7 1.6V9"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M4.6 10.2c.1-1 .9-1.4 1.8-1.4l19.4.2c1 0 1.7.6 1.7 1.6l-.3 14.6c0 1-.8 1.8-1.8 1.8L6.6 27c-1 0-1.8-.7-1.8-1.7z"
          fill="var(--p-amber)"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M5 16.4h22M14 14.4v4.2h4v-4.2"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      Toolbench
    </span>
  );
}

/** Back: history when there is some, otherwise Home. */
export function useBack() {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  return () => (canGoBack ? router.history.back() : router.navigate({ to: "/" }));
}

export function BackButton() {
  const back = useBack();
  return (
    <button type="button" className="ibtn" aria-label="Back" onClick={back}>
      <Icon name="back" size={24} />
    </button>
  );
}

/** Sticky 64px bar (56px beside a banner ad); the hairline appears once the page scrolls. */
export function AppBar({ children, sub }: { children: ReactNode; sub?: boolean }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(scrollY > 4);
    on();
    addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, []);
  return <header className={"appbar" + (sub ? " sub" : "") + (scrolled ? " scrolled" : "")}>{children}</header>;
}

/** Title + back for sub screens. */
export function SubBar({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <AppBar sub>
      <BackButton />
      <h1>
        {title}
        {sub && <small>{sub}</small>}
      </h1>
      {children}
    </AppBar>
  );
}

const TABS: [to: string, label: string, icon: IconName, match: string[]][] = [
  ["/", "Home", "home", ["/"]],
  ["/browse", "Browse", "grid", ["/browse", "/group", "/search"]],
  ["/library", "Library", "book", ["/library"]],
  ["/settings", "Settings", "gear", ["/settings"]],
];

export function BottomNav() {
  const path = useLocation({ select: (l) => l.pathname });
  return (
    <nav className="bnav" aria-label="Main">
      {TABS.map(([to, label, icon, match]) => {
        const on = match.some((m) => (m === "/" ? path === "/" : path.startsWith(m)));
        return (
          <Link key={to} to={to} aria-current={on ? "page" : undefined}>
            <span className="pill">
              <Icon name={icon} size={22} />
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Replaces the bottom nav on tool screens: a status note and the main actions. */
export function ActionBar({ note, children }: { note?: ReactNode; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    document.body.classList.add("has-act");
    // The page keeps its last option clear of the bar, however tall the bar grows (two rows of buttons, a note).
    const el = ref.current;
    const ro = el && new ResizeObserver(() => document.body.style.setProperty("--actbar-h", `${el.offsetHeight}px`));
    if (el) ro?.observe(el);
    return () => {
      ro?.disconnect();
      document.body.classList.remove("has-act");
      document.body.style.removeProperty("--actbar-h");
    };
  }, []);
  return (
    <div ref={ref} className="actbar">
      {note}
      {children && <div className="btns">{children}</div>}
    </div>
  );
}

export { IconButton };
