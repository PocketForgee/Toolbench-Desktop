// The UI kit (build-plan/PHASE-02.md step 4). Class names match src/ui/ui.css, ported from the Android prototype.
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from "react";
import { Link } from "@tanstack/react-router";
import { PLATFORM } from "../core/catalog";
import { Icon } from "../design/Icon";
import { PC, useGlide, useHeld } from "./motion";
import { rich } from "./rich";
import type { IconName } from "../design/icons";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// ---------- buttons ----------
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger";
  grow?: boolean;
  icon?: IconName;
};
/** The signature button: ink outline, offset shadow, presses flat. */
export function Button({ variant = "secondary", grow, icon, className, children, ...rest }: BtnProps) {
  return (
    <button
      type="button"
      className={cx("ink", variant !== "secondary" && variant, grow && "grow", className)}
      {...rest}
    >
      {icon && <Icon name={icon} size={20} />}
      {children}
    </button>
  );
}

export function IconButton({
  icon,
  label,
  size = 22,
  pressed,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; size?: 20 | 22; pressed?: boolean }) {
  return (
    <button type="button" className="ibtn" aria-label={label} aria-pressed={pressed} {...rest}>
      <Icon name={icon} size={size} />
    </button>
  );
}

// ---------- choice controls ----------
type Choice<V> = [value: V, label: string];

/** In the Windows app the arrow keys move the choice, as in any Windows program. */
const arrows = PC
  ? (e: KeyboardEvent<HTMLElement>) => {
      const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!by || e.altKey || e.ctrlKey) return;
      const all = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
      const to = all[(all.indexOf(document.activeElement as HTMLButtonElement) + by + all.length) % all.length];
      e.preventDefault();
      to?.focus();
      to?.click();
    }
  : undefined;

export function Segmented<V extends string | number>({
  label,
  labelledBy,
  value,
  choices,
  onChange,
  disabled,
}: {
  label?: string;
  labelledBy?: string;
  value: V;
  choices: Choice<V>[];
  onChange(v: V): void;
  disabled?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  useGlide(box, '[aria-checked="true"]', value);
  return (
    <div ref={box} className="seg" role="radiogroup" aria-label={label} aria-labelledby={labelledBy} onKeyDown={arrows}>
      {choices.map(([v, l]) => (
        <button
          key={String(v)}
          type="button"
          role="radio"
          aria-checked={v === value}
          disabled={disabled}
          onClick={() => onChange(v)}
        >
          {rich(String(l))}
        </button>
      ))}
    </div>
  );
}

export function Chips<V extends string | number>({
  labelledBy,
  value,
  choices,
  onChange,
  disabled,
}: {
  labelledBy?: string;
  value: V;
  choices: Choice<V>[];
  onChange(v: V): void;
  disabled?: boolean;
}) {
  return (
    <div className="chips" role="radiogroup" aria-labelledby={labelledBy} onKeyDown={arrows}>
      {choices.map(([v, l]) => (
        <button
          key={String(v)}
          type="button"
          role="radio"
          className="chip num"
          aria-checked={v === value}
          disabled={disabled}
          onClick={() => onChange(v)}
        >
          {rich(String(l))}
        </button>
      ))}
    </div>
  );
}

/** A plain chip that acts (e.g. a search suggestion). */
export function Chip({ children, onClick }: { children: ReactNode; onClick(): void }) {
  return (
    <button type="button" className="chip" onClick={onClick}>
      {children}
    </button>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  ends,
  onChange,
  disabled,
  format = String,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  ends?: [string, string];
  onChange(v: number): void;
  disabled?: boolean;
  format?: (v: number) => string;
}) {
  const id = useId();
  return (
    <>
      <div className="opt-h">
        <label htmlFor={id}>{rich(label)}</label>
        <span className="v num">{format(value)}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        style={PC ? { ["--at" as string]: `${((value - min) / (max - min || 1)) * 100}%` } : undefined}
        onChange={(e) => onChange(+e.target.value)}
      />
      {ends && (
        <div className="range-ends">
          <span>{ends[0]}</span>
          <span>{ends[1]}</span>
        </div>
      )}
    </>
  );
}

// ---------- surfaces and rows ----------
export const Card = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cx("card", className)}>{children}</div>
);

export function Section({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="sec">
      <div className="sec-h">
        <h2>{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

export const Empty = ({ title, icon, children }: { title: string; icon?: IconName; children?: ReactNode }) => (
  <div className="empty" role="status">
    {PC && (
      <span className="empty-art" aria-hidden="true">
        <Icon
          name={icon ?? (/match/.test(title) ? "search" : /^(All|Every)/.test(title) ? "check" : "file")}
          size={24}
        />
      </span>
    )}
    <b>{title}</b>
    {children}
  </div>
);

export const Dot = ({ color }: { color: string }) => (
  <span className="dot" style={{ ["--d" as string]: color }} aria-hidden="true" />
);

type RowBody = {
  icon?: IconName;
  /** A pastel behind the icon (the group's), as a small rounded badge. */
  tint?: string;
  lead?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  trail?: ReactNode;
  chev?: boolean;
};
export const IconBadge = ({
  icon,
  tint,
  size = 20,
}: {
  icon: IconName;
  tint: string;
  size?: 16 | 18 | 20 | 22 | 26 | 30;
}) => (
  <span className="ico" style={{ ["--h" as string]: tint }} aria-hidden="true">
    <Icon name={icon} size={size} />
  </span>
);

const RowInner = ({ icon, tint, lead, title, sub, trail, chev }: RowBody) => (
  <>
    {lead ?? (icon && (tint ? <IconBadge icon={icon} tint={tint} /> : <Icon name={icon} size={20} />))}
    <span className="tx">
      <span className="t">{title}</span>
      {sub != null && sub !== "" && <span className="s">{sub}</span>}
    </span>
    {trail}
    {chev && <Icon name="chev" size={18} />}
  </>
);

/** A list row: a link (`to`), a button (`onClick`) or static content. */
export function ListRow(props: RowBody & { to?: string; onClick?: () => void; label?: string; disabled?: boolean }) {
  const { to, onClick, label, disabled, ...body } = props;
  if (to)
    return (
      <Link to={to} className="row" aria-label={label}>
        <RowInner {...body} />
      </Link>
    );
  if (onClick)
    return (
      <button type="button" className="row" onClick={onClick} aria-label={label} disabled={disabled}>
        <RowInner {...body} />
      </button>
    );
  return (
    <div className="row">
      <RowInner {...body} />
    </div>
  );
}

export const List = ({ ref, children }: { ref?: Ref<HTMLUListElement>; children: ReactNode }) => (
  <ul ref={ref} className="list">
    {children}
  </ul>
);

export function Tile({ icon, label, onClick }: { icon: IconName; label: string; onClick(): void }) {
  return (
    <button type="button" className="tile" onClick={onClick}>
      <Icon name={icon} size={22} />
      <span>{label}</span>
    </button>
  );
}

// ---------- progress and results ----------
export function Progress({ value, label }: { value: number; label?: string }) {
  const v = Math.min(1, Math.max(0, value));
  return (
    <div
      className="bar"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
    >
      <i style={{ transform: `scaleX(${Math.max(0.02, v)})` }} />
    </div>
  );
}

/** Before/after bars (DESIGN.md: peach is before, sage is after). */
export function ResultBars({ before, after, format }: { before: number; after: number; format(n: number): string }) {
  return (
    <div className="cmp" role="img" aria-label={`Before ${format(before)}, after ${format(after)}`}>
      <span className="lab">Before</span>
      <span className="b before" />
      <span className="n">{format(before)}</span>
      <span className="lab">After</span>
      <span className="b after" style={{ transform: `scaleX(${before ? Math.max(0.03, after / before) : 1})` }} />
      <span className="n">{format(after)}</span>
    </div>
  );
}

/** A tick in a circle that draws itself when a job is finished (Windows). */
export const DoneMark = ({ size = 40 }: { size?: number }) => (
  <svg
    className="donemark"
    viewBox="0 0 40 40"
    width={size}
    height={size}
    fill="none"
    stroke="currentColor"
    strokeWidth={2.2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path pathLength={1} d="M19 4.5c9.4-.8 16.7 5.7 16.5 15S28.8 35.7 19.5 35.5 4.3 28.5 4.5 19.3 11.5 4.3 21 4.7" />
    <path pathLength={1} d="M12.5 20.500c2.3 1.8 3.7 3.6 5 6 2.8-5.6 5.7-9.2 10.3-12.8" />
  </svg>
);

/** "From Image Compressor → 6 photos": where the input came from. */
export function ChainLine({ from, what }: { from: string; what: string }) {
  return (
    <p className="chain">
      From <span>{from}</span>
      <Icon name="send" size={14} />
      <span>{what}</span>
    </p>
  );
}

// ---------- drop area ----------
export function Papers() {
  return (
    <div className="papers" aria-hidden="true">
      <div className="pp photo">
        <svg viewBox="0 0 112 72">
          <rect width="112" height="72" fill="var(--p-blue)" />
          <circle cx="82" cy="20" r="9" fill="var(--p-amber)" stroke="var(--outline)" strokeWidth="2" />
          <path
            d="M-2 60 28 34l18 16 20-22 48 34v12H-2z"
            fill="var(--p-sage)"
            stroke="var(--outline)"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <div className="pp doc">
        <span className="tag">PDF</span>
        <i />
        <i />
        <i />
        <i />
      </div>
      <div className="pp sheet">
        <div className="g">
          {Array.from({ length: 12 }, (_, i) => (
            <b key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}

export type DropKind = "any" | "image" | "video" | "audio" | "pdf" | "sheet" | "text" | "archive" | "file";

/** The drop area's drawing and the result's icon follow what the tool takes. */
export function dropKind(io: string, exts: string[]): DropKind {
  if (io === "image[]") return "image";
  if (io === "video") return "video";
  if (io === "audio") return "audio";
  if (io === "pdf" || io === "pdf[]") return "pdf";
  if (io === "csv") return "sheet";
  if (io === "archive" || exts.some((e) => /^(zip|rar|7z|tar|gz|tgz)$/.test(e))) return "archive";
  if (exts.length && exts.every((e) => /^(csv|tsv|xlsx|xls|ods|parquet)$/.test(e))) return "sheet";
  if (exts.length && exts.every((e) => /^(txt|md|json|xml|srt|vtt|html)$/.test(e))) return "text";
  if (exts.length && exts.every((e) => e === "pdf")) return "pdf";
  if (PC && exts.length && exts.every((e) => /^(jpe?g|png|webp|gif|bmp|avif|tiff?|ico|svg|hei[cf])$/.test(e)))
    return "image";
  return "file";
}
/** The papers in a drop area, drawn as what the tool takes: a photo, a film strip, a waveform, a PDF… */
export function DropArt({ kind, label }: { kind: DropKind; label?: string }) {
  if (kind === "any") return <Papers />;
  const tag = { pdf: "PDF", sheet: "CSV", text: "TXT", archive: "ZIP", file: "FILE" } as Record<string, string>;
  return (
    <div className={`papers one ${kind}`} aria-hidden="true">
      {kind === "image" ? (
        <>
          <div className="pp photo back" />
          <div className="pp photo">
            <svg viewBox="0 0 112 72">
              <rect width="112" height="72" fill="var(--p-blue)" />
              <circle cx="82" cy="20" r="9" fill="var(--p-amber)" stroke="var(--outline)" strokeWidth="2" />
              <path
                d="M-2 60 28 34l18 16 20-22 48 34v12H-2z"
                fill="var(--p-sage)"
                stroke="var(--outline)"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </>
      ) : kind === "video" ? (
        <div className="pp film">
          <svg viewBox="0 0 112 72">
            <rect width="112" height="72" fill="var(--p-rose)" />
            <path d="M0 0h112v10H0zM0 62h112v10H0z" fill="var(--card)" />
            <path
              d="M8 3h6v4H8zM24 3h6v4h-6zM40 3h6v4h-6zM56 3h6v4h-6zM72 3h6v4h-6zM88 3h6v4h-6zM8 65h6v4H8zM24 65h6v4h-6zM40 65h6v4h-6zM56 65h6v4h-6zM72 65h6v4h-6zM88 65h6v4h-6z"
              fill="var(--outline)"
            />
            <path
              d="m48 24 18 12-18 12z"
              fill="var(--card)"
              stroke="var(--outline)"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      ) : kind === "audio" ? (
        <div className="pp wavecard">
          <svg viewBox="0 0 112 56">
            <path
              d="M8 28h4M18 20v16M26 12v32M34 22v12M42 6v44M50 16v24M58 24v8M66 10v36M74 18v20M82 26v4M90 14v28M98 22v12M104 28h2"
              stroke="var(--outline)"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
        </div>
      ) : (
        <div className="pp doc">
          <span className="tag" data-k={kind}>
            {label ?? tag[kind]}
          </span>
          {kind === "sheet" ? (
            <div className="g">
              {Array.from({ length: 12 }, (_, i) => (
                <b key={i} />
              ))}
            </div>
          ) : (
            <>
              <i />
              <i />
              <i />
              <i />
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** In the Windows app the whole area is the target: a click beside the button presses it. */
export const dropClick = PC
  ? (e: { target: EventTarget; currentTarget: HTMLElement }) => {
      if (!(e.target as Element).closest("button, a, input, label")) e.currentTarget.querySelector("button")?.click();
    }
  : undefined;

export function DropArea({
  title,
  text,
  note,
  art = "any",
  compact,
  children,
}: {
  title: string;
  text: string;
  note?: string;
  art?: DropKind;
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={compact ? "drop compact" : "drop"} onClick={dropClick}>
      <DropArt kind={art} />
      <h2>{title}</h2>
      <p>{text}</p>
      <div className="btns">{children}</div>
      {note && <span className="hand">{note}</span>}
    </div>
  );
}

// ---------- sheets ----------
/** Bottom sheet on a native <dialog>: focus trap, Esc and the back gesture come free. */
export function BottomSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose(): void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal?.();
      // The first control is Close; a dialog with a search is there to be typed in.
      if (PC) d.querySelector<HTMLElement>('input[type="search"]')?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);
  const shown = useHeld(open, children);
  const name = useHeld(open, title);
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={id}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      {/* The padding sits inside, so a tap on it isn't taken for a tap outside the sheet. */}
      <div className="sheet-in">
        {PLATFORM === "windows" ? (
          <span className="sheet-x">
            <IconButton icon="x" size={20} label="Close" onClick={onClose} />
          </span>
        ) : (
          <div className="handle" />
        )}
        <h2 id={id}>{name}</h2>
        {shown}
      </div>
    </dialog>
  );
}

// ---------- dropdown ----------
/** On Windows the choices open as a menu at the control, with arrow keys, Home and End, and typing to find one. */
function Menu({
  at,
  open,
  onClose,
  children,
}: {
  at: HTMLElement;
  open: boolean;
  onClose(): void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const typed = useRef({ s: "", t: 0 });
  useEffect(() => {
    const d = ref.current!;
    if (!open) return d.close?.();
    d.showModal?.();
    const r = at.getBoundingClientRect();
    const below = innerHeight - r.bottom - 16;
    const above = r.top - 16;
    const up = below < Math.min(d.scrollHeight, 320) && above > below;
    d.toggleAttribute("data-up", up);
    d.style.minWidth = `${Math.max(r.width, 160)}px`;
    d.style.maxHeight = `${Math.min(up ? above : below, 420)}px`;
    d.style.left = `${Math.max(8, Math.min(r.left, innerWidth - d.offsetWidth - 8))}px`;
    d.style.top = `${up ? r.top - d.offsetHeight - 4 : r.bottom + 4}px`;
    (d.querySelector<HTMLElement>('[aria-checked="true"]') ?? d.querySelector("button"))?.focus();
  }, [at, open]);
  return (
    <dialog
      ref={ref}
      className="menu"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      onKeyDown={(e) => {
        const all = [...ref.current!.querySelectorAll("button")];
        const i = all.indexOf(document.activeElement as HTMLButtonElement);
        let to: HTMLButtonElement | undefined;
        if (e.key === "ArrowDown") to = all[Math.min(i + 1, all.length - 1)];
        else if (e.key === "ArrowUp") to = all[Math.max(i - 1, 0)];
        else if (e.key === "Home") to = all[0];
        else if (e.key === "End") to = all.at(-1);
        else if (e.key.length === 1 && e.key !== " " && !e.ctrlKey) {
          const t = typed.current;
          t.s = (e.timeStamp - t.t < 800 ? t.s : "") + e.key.toLowerCase();
          t.t = e.timeStamp;
          to = all.find((b) => b.textContent.trim().toLowerCase().startsWith(t.s));
        } else return;
        e.preventDefault();
        to?.focus();
      }}
    >
      {children}
    </dialog>
  );
}

/**
 * The app's dropdown: a pill that shows the choice, opening a rounded sheet of choices with a check on the
 * current one. It stands in for every native <select>, whose Android dialog ignores the theme.
 */
export function Select<V extends string | number>({
  value,
  options,
  onChange,
  label,
  placeholder = "Choose…",
  disabled,
  id,
  onFocus,
  className,
  short,
}: {
  value: V;
  options: Choice<V>[];
  onChange(v: V): void;
  /** Names the control and titles the sheet. */
  label: string;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  onFocus?: () => void;
  className?: string;
  /** What the pill shows in a tight toolbar ("2 / 9", an icon); the sheet still lists the full choices. */
  short?: ReactNode;
}) {
  const [open, setOpen] = useState<HTMLElement | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const menuAt = useHeld(!!open, open);
  const cur = options.find(([v]) => v === value);
  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.scrollIntoView({ block: "center" });
  }, [open]);
  const choices = (
    <ul ref={list} className="picklist" role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => (
        <li key={String(v)}>
          <button
            type="button"
            role="radio"
            aria-checked={v === value}
            onClick={() => {
              onChange(v);
              setOpen(null);
            }}
          >
            <span>{rich(l)}</span>
            {v === value && <Icon name="check" size={20} />}
          </button>
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <button
        type="button"
        id={id}
        className={cx("selpill", className)}
        aria-haspopup="dialog"
        aria-label={`${label}: ${cur?.[1] ?? placeholder}`}
        disabled={disabled}
        data-open={(PC && open !== null) || undefined}
        onFocus={onFocus}
        onClick={(e) => setOpen(e.currentTarget)}
      >
        <span className={cur || short ? undefined : "ph"}>{short ?? rich(cur?.[1] ?? placeholder)}</span>
        {!short && <Icon name="chevdown" size={18} />}
      </button>
      {PLATFORM === "windows"
        ? menuAt && (
            <Menu at={menuAt} open={!!open} onClose={() => setOpen(null)}>
              {choices}
            </Menu>
          )
        : open && (
            <BottomSheet open onClose={() => setOpen(null)} title={label}>
              {choices}
            </BottomSheet>
          )}
    </>
  );
}
