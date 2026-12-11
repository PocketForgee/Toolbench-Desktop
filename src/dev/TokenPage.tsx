import { useEffect, useState } from "react";
import { engineVersion, inTauri, ping } from "../core/ipc";
import { Icon } from "../design/Icon";
import { ICON, type IconName } from "../design/icons";

const SURFACES = ["paper", "side", "card", "raised"];
const INKS = ["ink", "ink2", "ink3", "accent", "ok", "bad"];
const PASTELS = ["p-blue", "p-peach", "p-sage", "p-lavender", "p-amber", "p-rose"];
const THEME_COLOR = { light: "#F7F2E8", dark: "#161A2E" } as const;

// DESIGN.md §3.2 Android scale.
const TYPE: [string, string][] = [
  ["text-[44px] leading-[48px] font-semibold tracking-[-0.03em] tnum", "−74%"],
  ["text-[24px] leading-[30px] font-semibold", "Drop area title"],
  ["text-[20px] leading-[28px] font-semibold", "App bar title"],
  ["text-[17px] leading-[24px] font-semibold", "Section heading"],
  ["text-[16px] leading-[24px]", "Body, list titles, buttons"],
  ["text-[14px] leading-[20px] text-ink2", "Row subtitle, notes"],
  ["text-[12px] leading-[16px] text-ink3", "Tab labels, small meta"],
];

function Swatch({ name }: { name: string }) {
  return (
    <li className="flex items-center gap-3 min-h-11">
      <span className="size-10 shrink-0 rounded-[10px] border border-line2" style={{ background: `var(--${name})` }} />
      <code className="text-[14px] text-ink2">--{name}</code>
    </li>
  );
}

export function TokenPage() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [engine, setEngine] = useState<string>(inTauri() ? "…" : "not available in a browser");
  const [platform, setPlatform] = useState<string>(inTauri() ? "…" : "browser");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[theme]);
  }, [theme]);

  useEffect(() => {
    if (!inTauri()) return;
    engineVersion().then(setEngine, (e) => setEngine(`error: ${String(e)}`));
    ping().then(setPlatform, (e) => setPlatform(`error: ${String(e)}`));
  }, []);

  const next = theme === "light" ? "dark" : "light";

  return (
    <div className="mx-auto max-w-[480px] min-h-dvh pb-12">
      <header className="sticky top-0 z-10 flex h-16 items-center gap-2 bg-paper px-4">
        <h1 className="flex-1 text-[20px] leading-[28px] font-semibold">Design tokens</h1>
        <button
          type="button"
          onClick={() => setTheme(next)}
          aria-label={`Switch to ${next} theme`}
          className="grid size-11 place-items-center rounded-[10px] text-ink3 hover:bg-raised"
        >
          <Icon name={theme === "light" ? "moon" : "sun"} size={22} />
        </button>
      </header>

      <main className="flex flex-col gap-7 px-4">
        <section aria-labelledby="engine-h" className="rounded-[16px] border border-line2 bg-card p-4">
          <h2 id="engine-h" className="text-[17px] leading-[24px] font-semibold">
            Engine
          </h2>
          <p className="text-[14px] leading-[20px] text-ink2">
            Version{" "}
            <span data-testid="engine-version" className="tnum text-ink">
              {engine}
            </span>
          </p>
          <p className="text-[14px] leading-[20px] text-ink2">
            Running on{" "}
            <span data-testid="platform" className="tnum text-ink">
              {platform}
            </span>
          </p>
          <p className="mt-2 font-hand text-[22px] leading-[28px] text-ink2">nothing leaves this phone</p>
        </section>

        <section aria-labelledby="buttons-h" className="flex flex-col gap-3">
          <h2 id="buttons-h" className="text-[17px] leading-[24px] font-semibold">
            Buttons
          </h2>
          <div className="flex gap-4">
            <button type="button" className="ink h-12 flex-1 bg-btn-bg px-5 font-medium text-btn-fg">
              Compress
            </button>
            <button type="button" className="ink h-12 flex-1 bg-card px-5 font-medium text-ink">
              Send to
            </button>
          </div>
          <p className="text-[14px] leading-[20px] text-ink2">Press and hold: the button sinks into its shadow.</p>
        </section>

        <section aria-labelledby="colour-h" className="flex flex-col gap-3">
          <h2 id="colour-h" className="text-[17px] leading-[24px] font-semibold">
            Colour
          </h2>
          {[SURFACES, INKS, PASTELS].map((group, i) => (
            <ul key={i} className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-[16px] border border-line2 bg-card p-4">
              {group.map((n) => (
                <Swatch key={n} name={n} />
              ))}
            </ul>
          ))}
        </section>

        <section aria-labelledby="type-h" className="flex flex-col gap-3">
          <h2 id="type-h" className="text-[17px] leading-[24px] font-semibold">
            Type
          </h2>
          <div className="flex flex-col gap-3 rounded-[16px] border border-line2 bg-card p-4">
            {TYPE.map(([cls, label]) => (
              <p key={label} className={cls}>
                {label}
              </p>
            ))}
          </div>
        </section>

        <section aria-labelledby="icons-h" className="flex flex-col gap-3">
          <h2 id="icons-h" className="text-[17px] leading-[24px] font-semibold">
            Icons <span className="tnum text-[14px] font-normal text-ink3">{Object.keys(ICON).length}</span>
          </h2>
          <ul className="grid grid-cols-8 gap-2 rounded-[16px] border border-line2 bg-card p-4 text-ink3">
            {(Object.keys(ICON) as IconName[]).map((n) => (
              <li key={n} title={n} className="grid h-11 place-items-center">
                <Icon name={n} size={20} />
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
