// The UI kit (build-plan/PHASE-02.md step 4). Class names match src/ui/ui.css, ported from the Android prototype.
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Icon } from "../design/Icon";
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
  return (
    <div className="seg" role="radiogroup" aria-label={label} aria-labelledby={labelledBy}>
      {choices.map(([v, l]) => (
        <button
          key={String(v)}
          type="button"
          role="radio"
          aria-checked={v === value}
          disabled={disabled}
          onClick={() => onChange(v)}
        >
          {l}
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
    <div className="chips" role="radiogroup" aria-labelledby={labelledBy}>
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
          {l}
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
        <label htmlFor={id}>{label}</label>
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

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="empty" role="status">
    <b>{title}</b>
    {children}
  </div>
);

export const Dot = ({ color }: { color: string }) => (
  <span className="dot" style={{ ["--d" as string]: color }} aria-hidden="true" />
);

type RowBody = {
  icon?: IconName;
  lead?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  trail?: ReactNode;
  chev?: boolean;
};
const RowInner = ({ icon, lead, title, sub, trail, chev }: RowBody) => (
  <>
    {lead ?? (icon && <Icon name={icon} size={20} />)}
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

export const List = ({ children }: { children: ReactNode }) => <ul className="list">{children}</ul>;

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

export function DropArea({
  title,
  text,
  note,
  children,
}: {
  title: string;
  text: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <div className="drop">
      <Papers />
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
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={id}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="handle" />
      <h2 id={id}>{title}</h2>
      {children}
    </dialog>
  );
}
