// Currency Converter: converts with the last rates this device has (a shipped snapshot at first), and fetches
// the ECB's latest only when "Update rates" is tapped. Nothing is sent but the request for the rates.
import { useEffect, useMemo, useState } from "react";
import { db } from "../../core/db";
import { fmtNum, parseNum } from "../../core/format";
import { About, copyText, errorText, type AnyDef } from "../../templates/common";
import { toast } from "../../ui/feedback";
import { Button, Card, Section, Select } from "../../ui/kit";
import { ageDays, convert, fetchRates, parseRates, SEED, type Rates } from "./fx";

const KEY = "fx:rates";
const POPULAR = ["USD", "EUR", "GBP", "INR", "JPY", "CNY", "AUD", "CAD", "CHF", "SGD"];

let names: Intl.DisplayNames | null = null;
const nameOf = (c: string) => {
  try {
    names ??= new Intl.DisplayNames(undefined, { type: "currency" });
    return names.of(c) ?? c;
  } catch {
    return c;
  }
};

export default function Currency({ def }: { def: AnyDef }) {
  const [rates, setRates] = useState<Rates>(SEED);
  const [amount, setAmount] = useState("100");
  const [from, setFrom] = useState("USD");
  const [to, setTo] = useState("INR");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([db.setting(KEY), db.setting("fx:pair")]).then(([r, p]) => {
      try {
        if (r) {
          const got = parseRates(JSON.parse(r));
          if (got.date >= SEED.date) setRates(got);
        }
      } catch {
        /* a damaged copy: keep the shipped rates */
      }
      const [f, t] = (p ?? "").split(">");
      if (f && t) {
        setFrom(f);
        setTo(t);
      }
    });
  }, []);
  useEffect(() => void db.setSetting("fx:pair", `${from}>${to}`).catch(() => undefined), [from, to]);

  const codes = useMemo(() => Object.keys(rates.rates).sort(), [rates]);
  const n = parseNum(amount);
  const ok = Number.isFinite(n);
  const out = ok && rates.rates[from] && rates.rates[to] ? convert(n, from, to, rates) : NaN;
  const one = rates.rates[from] && rates.rates[to] ? convert(1, from, to, rates) : NaN;
  const age = ageDays(rates.date);

  const update = async () => {
    setErr(null);
    setBusy(true);
    try {
      const r = await fetchRates();
      setRates(r);
      await db.setSetting(KEY, JSON.stringify(r));
      toast(`Rates from ${r.date}`);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const pick = (label: string, v: string, set: (c: string) => void) => (
    <label className="lf" style={{ flex: 1, minWidth: 0 }}>
      <span>{label}</span>
      <Select label={label} value={v} options={codes.map((c) => [c, `${c}, ${nameOf(c)}`])} onChange={set} />
    </label>
  );

  return (
    <main className="main screen" style={{ paddingBottom: 120 }}>
      <About def={def} />
      <Card>
        <label className="lf">
          <span>Amount</span>
          <input
            className="field num"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            aria-invalid={!ok}
          />
        </label>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
          {pick("From", from, setFrom)}
          <Button
            aria-label="Swap currencies"
            onClick={() => {
              setFrom(to);
              setTo(from);
            }}
          >
            ⇄
          </Button>
          {pick("To", to, setTo)}
        </div>
        <p style={{ fontSize: 28, margin: "16px 0 4px", overflowWrap: "anywhere" }} aria-live="polite">
          {ok ? `${fmtNum(out, 2)} ${to}` : "Type an amount"}
        </p>
        <p className="what" style={{ margin: 0 }}>
          1 {from} = {fmtNum(one, 4)} {to} · 1 {to} = {fmtNum(1 / one, 4)} {from}
        </p>
        {ok && (
          <div style={{ marginTop: 8 }}>
            <Button onClick={() => void copyText(fmtNum(out, 2))}>Copy</Button>
          </div>
        )}
      </Card>
      <div className="ws-side">
        <Section
          title="Rates"
          right={
            <Button disabled={busy} onClick={() => void update()}>
              {busy ? "Updating…" : "Update rates"}
            </Button>
          }
        >
          <p style={{ margin: 0 }}>
            European Central Bank reference rates of {rates.date}
            {age > 0 ? ` (${age} day${age === 1 ? "" : "s"} old)` : ""}.
          </p>
          <p className="what" style={{ margin: "4px 0 0" }}>
            Updating needs internet; the last rates stay on this device for offline use. The ECB publishes once each
            working day around 16:00 CET. Banks and card networks add their own margin, so what you pay may differ.
          </p>
          {err && (
            <p className="err-inline" role="alert">
              {err}
            </p>
          )}
        </Section>
        <Section title={`${fmtNum(ok ? n : 1, 2)} ${from} in other currencies`}>
          {POPULAR.filter((c) => c !== from && rates.rates[c]).map((c) => (
            <p key={c} style={{ margin: "0 0 4px", display: "flex", justifyContent: "space-between" }}>
              <span>
                {c} <span className="what">{nameOf(c)}</span>
              </span>
              <span className="num">{fmtNum(convert(ok ? n : 1, from, c, rates), 2)}</span>
            </p>
          ))}
        </Section>
      </div>
    </main>
  );
}
