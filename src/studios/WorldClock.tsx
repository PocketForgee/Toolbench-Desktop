// World Clock: your chosen cities ticking each second, kept on this device; daylight saving from the device's zone data.
import { useEffect, useMemo, useState } from "react";
import { db } from "../core/db";
import { ActionBar } from "../shell/frame";
import { zoneOffset } from "../tools/_lib/dates";
import { About, type AnyDef } from "../templates/common";
import { Button, Card, Section } from "../ui/kit";

const KEY = "list:world-clock";
const START = ["UTC", "Europe/London", "America/New_York", "Asia/Dubai", "Asia/Tokyo"];
// Big cities that aren't IANA zone names.
const ALIAS: Record<string, string> = {
  mumbai: "Asia/Kolkata",
  delhi: "Asia/Kolkata",
  "new delhi": "Asia/Kolkata",
  bangalore: "Asia/Kolkata",
  bengaluru: "Asia/Kolkata",
  chennai: "Asia/Kolkata",
  hyderabad: "Asia/Kolkata",
  pune: "Asia/Kolkata",
  beijing: "Asia/Shanghai",
  "hong kong": "Asia/Hong_Kong",
  "san francisco": "America/Los_Angeles",
  seattle: "America/Los_Angeles",
  washington: "America/New_York",
  boston: "America/New_York",
  miami: "America/New_York",
  dallas: "America/Chicago",
  houston: "America/Chicago",
  "abu dhabi": "Asia/Dubai",
  doha: "Asia/Qatar",
  riyadh: "Asia/Riyadh",
  munich: "Europe/Berlin",
  milan: "Europe/Rome",
  geneva: "Europe/Zurich",
  osaka: "Asia/Tokyo",
  melbourne: "Australia/Melbourne",
  sydney: "Australia/Sydney",
};
const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
const city = (z: string) => z.split("/").pop()!.replace(/_/g, " ");
const gap = (m: number) =>
  m === 0
    ? "same time"
    : `${m > 0 ? "+" : "−"}${Math.floor(Math.abs(m) / 60)}${Math.abs(m) % 60 ? `:${String(Math.abs(m) % 60).padStart(2, "0")}` : ""} h`;

export default function WorldClock({ def }: { def: AnyDef }) {
  const [zones, setZones] = useState<string[]>(START);
  const [now, setNow] = useState(() => Date.now());
  const [q, setQ] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const all = useMemo(
    () => (Intl as unknown as { supportedValuesOf?(k: string): string[] }).supportedValuesOf?.("timeZone") ?? [],
    [],
  );

  useEffect(() => {
    db.setting(KEY).then(
      (v) => v && setZones(JSON.parse(v) as string[]),
      () => {},
    );
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const save = (z: string[]) => {
    setZones(z);
    void db.setSetting(KEY, JSON.stringify(z));
  };
  const add = () => {
    const want = q.trim().toLowerCase().replace(/\s+/g, "_");
    const alias = ALIAS[q.trim().toLowerCase()];
    const z =
      alias ??
      all.find((x) => x.toLowerCase() === want) ??
      all.find((x) => city(x).toLowerCase().replace(/\s+/g, "_") === want) ??
      all.find((x) => x.toLowerCase().includes(want));
    if (!want || !z) return setErr("No time zone by that name. Try a city like Mumbai, Paris or Chicago.");
    if (!zones.includes(z)) save([...zones, z]);
    setQ("");
    setErr(null);
  };
  const mine = zoneOffset(now, here);
  const fmt = (z: string, o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: z, ...o }).format(now);
  const today = fmt(here, { weekday: "short", day: "numeric" });

  return (
    <>
      <main className="main screen">
        <About def={def} />
        <Card className="result dial">
          <div style={{ textAlign: "center" }} role="timer">
            <div className="big num">{fmt(here, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</div>
            <p className="what">
              {city(here)} · {fmt(here, { weekday: "long", day: "numeric", month: "long" })}
            </p>
          </div>
        </Card>
        <div className="ws-side">
          <Section title="Cities">
            {zones.map((z) => {
              const day = fmt(z, { weekday: "short", day: "numeric" });
              const h = Number(fmt(z, { hour: "2-digit", hourCycle: "h23" }));
              return (
                <Card key={z}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{ flex: 1 }}>
                      <b>{city(z)}</b>
                      <p className="what">
                        {gap(zoneOffset(now, z) - mine)}
                        {day !== today ? ` · ${day}` : ""}
                        {h < 6 || h >= 21 ? " · night" : ""}
                      </p>
                    </div>
                    <span className="num" style={{ fontSize: 24 }}>
                      {fmt(z, { hour: "2-digit", minute: "2-digit" })}
                    </span>
                    <button
                      className="lnk"
                      aria-label={`Remove ${city(z)}`}
                      onClick={() => save(zones.filter((x) => x !== z))}
                    >
                      Remove
                    </button>
                  </div>
                </Card>
              );
            })}
          </Section>
          <label className="field">
            <span>Add a city or time zone</span>
            <input
              className="input"
              list="tz-list"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && add()}
              placeholder="Mumbai, Paris, America/Chicago"
            />
            <datalist id="tz-list">
              {all.map((z) => (
                <option key={z} value={z} />
              ))}
            </datalist>
          </label>
          {err && (
            <p className="err-inline" role="alert">
              {err}
            </p>
          )}
        </div>
      </main>
      <ActionBar>
        <Button variant="primary" grow onClick={add} disabled={!q.trim()}>
          Add city
        </Button>
      </ActionBar>
    </>
  );
}
