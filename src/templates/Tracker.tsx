// Daily log kept in SQLite: series (habits, readings) × days (PHASE-02 step 5).
import { useEffect, useId, useState } from "react";
import { db, type Entry, type Series } from "../core/db";
import { dayOf } from "../core/format";
import { Icon } from "../design/Icon";
import { confirmBox, toast } from "../ui/feedback";
import { Button, Card, Empty, IconButton, Section } from "../ui/kit";
import { About, errorText, lightCtx, type AnyDef } from "./common";

export interface TrackerInput {
  series: Series[];
  entries: Entry[];
  today: string;
}
export interface SeriesSummary {
  id: number;
  streak: number;
  best: number;
  total: number;
}

const DAY = 86400000;
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function Tracker({ def }: { def: AnyDef }) {
  const cfg = def.tracker!;
  const nameId = useId();
  const [series, setSeries] = useState<Series[] | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [sums, setSums] = useState<SeriesSummary[]>([]);
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const today = new Date();
  const days = Array.from({ length: 7 }, (_, i) => new Date(today.getTime() - (6 - i) * DAY));
  const from = dayOf(new Date(today.getTime() - cfg.days * DAY));

  const [tick, setTick] = useState(0);
  const load = () => setTick((t) => t + 1);
  useEffect(() => {
    let live = true;
    Promise.all([db.trackerSeries(def.id), db.trackerEntries(def.id, from)]).then(([s, e]) => {
      if (!live) return;
      setSeries(s);
      setEntries(e);
      def
        .run({ series: s, entries: e, today: dayOf(new Date()) } satisfies TrackerInput, {}, lightCtx())
        .then(setSums, (x) => setErr(errorText(x)));
    });
    return () => {
      live = false;
    };
  }, [def, from, tick]);

  const has = (s: number, d: string) => entries.some((e) => e.series === s && e.day === d);
  const add = async () => {
    const n = name.trim();
    if (!n) return setErr(`Give the ${cfg.series} a name`);
    if (series?.some((s) => s.name.toLowerCase() === n.toLowerCase())) return setErr(`“${n}” is already on the list`);
    await db.addSeries(def.id, n);
    setName("");
    setErr(null);
    load();
  };

  return (
    <main className="main screen">
      <About def={def} />
      {series && !series.length && (
        <Card>
          <Empty title={`No ${cfg.series}s yet`}>Add one below, then tick each day you do it</Empty>
        </Card>
      )}
      {series?.map((s) => {
        const sum = sums.find((x) => x.id === s.id);
        return (
          <Section
            key={s.id}
            title={s.name}
            right={
              <IconButton
                icon="x"
                size={20}
                label={`Remove ${s.name}`}
                onClick={async () => {
                  if (await confirmBox(`Remove “${s.name}”?`, "Its days are deleted too.", "Remove")) {
                    await db.removeSeries(s.id);
                    toast("Removed", s.name);
                    load();
                  }
                }}
              />
            }
          >
            <Card className="opt">
              <div className="week">
                {days.map((d) => {
                  const key = dayOf(d);
                  const on = has(s.id, key);
                  const isToday = key === dayOf(today);
                  return (
                    <div key={key} className={"day" + (isToday ? " today" : "")}>
                      <span>{isToday ? "Today" : WEEKDAY[d.getDay()]}</span>
                      <button
                        type="button"
                        aria-pressed={on}
                        aria-label={`${s.name}, ${d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}`}
                        onClick={async () => {
                          await db.setEntry(s.id, key, on ? null : 1);
                          load();
                        }}
                      >
                        {on && <Icon name="check" size={20} />}
                      </button>
                    </div>
                  );
                })}
              </div>
              {sum && (
                <p className="num" style={{ margin: "12px 2px 0", color: "var(--ink2)", fontSize: 14 }}>
                  Streak {sum.streak} · Best {sum.best} · {sum.total} days in {cfg.days}
                </p>
              )}
            </Card>
          </Section>
        );
      })}
      <Section title={cfg.add}>
        <div style={{ display: "flex", gap: 12 }}>
          <label htmlFor={nameId} className="vh">
            Name
          </label>
          <input
            id={nameId}
            className="field"
            placeholder="Read 20 minutes"
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && add()}
          />
          <Button variant="primary" onClick={add}>
            Add
          </Button>
        </div>
        {err && (
          <p className="err-inline" role="alert">
            {err}
          </p>
        )}
      </Section>
    </main>
  );
}
