// Flashcards with spaced repetition (SM-2). Decks are kept in the app's database on this device.
import { useEffect, useMemo, useState } from "react";
import { db } from "../core/db";
import { ActionBar } from "../shell/frame";
import { About, copyText, type AnyDef } from "../templates/common";
import { Button, Card, Empty, Section } from "../ui/kit";
import { deckText, GRADES, merge, nextLabel, review, type Deck } from "./learn/model";

const KEY = "flashcards:decks";
/** Wall-clock time for event handlers (review dates are real dates). */
const clock = () => Date.now();
type Mode =
  { kind: "list" } | { kind: "edit"; id: string | null; name: string; text: string } | { kind: "study"; id: string };

export default function Flashcards({ def }: { def: AnyDef }) {
  const [decks, setDecks] = useState<Deck[]>([]);
  const [mode, setMode] = useState<Mode>({ kind: "list" });
  const [shown, setShown] = useState(false);
  const [armed, setArmed] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    db.setting(KEY).then(
      (v) => v && setDecks(JSON.parse(v) as Deck[]),
      () => {},
    );
  }, []);
  const save = (next: Deck[]) => {
    setDecks(next);
    void db.setSetting(KEY, JSON.stringify(next));
  };

  const deck = mode.kind === "study" ? decks.find((d) => d.id === mode.id) : undefined;
  const queue = useMemo(
    () =>
      deck
        ? deck.cards
            .map((c, i) => [c, i] as const)
            .filter(([c]) => c.due <= now)
            .sort((a, b) => a[0].due - b[0].due)
        : [],
    [deck, now],
  );
  const card = queue[0];

  const grade = (q: (typeof GRADES)[number][0]) => {
    if (!deck || !card) return;
    const t = clock();
    const cards = deck.cards.map((c, i) => (i === card[1] ? review(c, q, t) : c));
    save(decks.map((d) => (d.id === deck.id ? { ...d, cards } : d)));
    setShown(false);
    setNow(t);
  };
  const commit = () => {
    if (mode.kind !== "edit") return;
    const t = clock();
    const old = decks.find((d) => d.id === mode.id);
    const cards = merge(old?.cards ?? [], mode.text, t);
    if (!cards.length) return setErr("Add at least one card: front | back on each line.");
    const d: Deck = { id: mode.id ?? `${t}`, name: mode.name.trim() || "Deck", cards };
    save(old ? decks.map((x) => (x.id === d.id ? d : x)) : [d, ...decks]);
    setMode({ kind: "list" });
    setErr(null);
    setNow(t);
  };

  const dueIn = (d: Deck) => d.cards.filter((c) => c.due <= now).length;
  const nextDue = deck && !card && deck.cards.length ? Math.min(...deck.cards.map((c) => c.due)) : 0;

  return (
    <>
      <main className="main screen" style={{ paddingBottom: 200 }}>
        <About def={def} />
        {mode.kind === "edit" && (
          <Section title={mode.id ? "Edit deck" : "New deck"}>
            <Card>
              <label className="field">
                <span>Name</span>
                <input
                  className="input"
                  value={mode.name}
                  onChange={(e) => setMode({ ...mode, name: e.target.value })}
                  placeholder="Spanish verbs"
                />
              </label>
              <label className="field">
                <span>Cards: front | back, one per line (tabs from a spreadsheet work too)</span>
                <textarea
                  className="input"
                  rows={10}
                  value={mode.text}
                  onChange={(e) => setMode({ ...mode, text: e.target.value })}
                  placeholder={"hablar | to speak\ncomer | to eat"}
                />
              </label>
              {err && (
                <p className="err-inline" role="alert">
                  {err}
                </p>
              )}
            </Card>
          </Section>
        )}
        {mode.kind === "study" && deck && (
          <Section title={`${deck.name}: ${queue.length} due`}>
            {card ? (
              <Card className="result">
                <p className="big" style={{ fontSize: 30, lineHeight: "38px", whiteSpace: "pre-wrap" }}>
                  {card[0].front}
                </p>
                {shown && (
                  <p
                    className="what"
                    style={{ fontSize: 22, lineHeight: "30px", color: "var(--ink)", whiteSpace: "pre-wrap" }}
                    aria-live="polite"
                  >
                    {card[0].back}
                  </p>
                )}
              </Card>
            ) : (
              <Empty title="All done for now">
                {nextDue
                  ? `The next card is due ${new Date(nextDue).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}.`
                  : "This deck has no cards."}
              </Empty>
            )}
          </Section>
        )}
        {mode.kind === "list" &&
          (decks.length ? (
            <Section title="Decks">
              {decks.map((d) => (
                <Card key={d.id}>
                  <b>{d.name}</b>
                  <p className="what num">
                    {d.cards.length} card{d.cards.length === 1 ? "" : "s"}, {dueIn(d)} due now
                  </p>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                    <Button
                      variant="primary"
                      onClick={() => {
                        setNow(clock());
                        setShown(false);
                        setMode({ kind: "study", id: d.id });
                      }}
                    >
                      Study
                    </Button>
                    <Button onClick={() => setMode({ kind: "edit", id: d.id, name: d.name, text: deckText(d.cards) })}>
                      Edit
                    </Button>
                    <Button onClick={() => void copyText(deckText(d.cards))}>Copy cards</Button>
                    <Button
                      onClick={() => {
                        if (armed !== d.id) return setArmed(d.id);
                        save(decks.filter((x) => x.id !== d.id));
                        setArmed(null);
                      }}
                    >
                      {armed === d.id ? "Tap again to delete" : "Delete"}
                    </Button>
                  </div>
                </Card>
              ))}
            </Section>
          ) : (
            <Empty title="No decks yet">Make a deck by pasting cards, one per line: front | back.</Empty>
          ))}
      </main>
      <ActionBar>
        {mode.kind === "edit" ? (
          <>
            <Button
              onClick={() => {
                setMode({ kind: "list" });
                setErr(null);
              }}
            >
              Cancel
            </Button>
            <Button variant="primary" grow onClick={commit}>
              Save deck
            </Button>
          </>
        ) : mode.kind === "study" ? (
          card && shown ? (
            GRADES.map(([q, label]) => (
              <Button key={q} variant={q === 4 ? "primary" : "secondary"} grow onClick={() => grade(q)}>
                <span style={{ display: "flex", flexDirection: "column", lineHeight: 1.2 }}>
                  {label}
                  <small className="num">{nextLabel(card[0], q, now)}</small>
                </span>
              </Button>
            ))
          ) : (
            <>
              <Button onClick={() => setMode({ kind: "list" })}>Decks</Button>
              {card && (
                <Button variant="primary" grow onClick={() => setShown(true)}>
                  Show answer
                </Button>
              )}
            </>
          )
        ) : (
          <Button variant="primary" grow onClick={() => setMode({ kind: "edit", id: null, name: "", text: "" })}>
            New deck
          </Button>
        )}
      </ActionBar>
    </>
  );
}
