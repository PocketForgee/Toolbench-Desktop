// Typing speed test: type the passage shown; the clock starts on the first key. Net WPM, accuracy, best kept.
import { useEffect, useMemo, useRef, useState } from "react";
import { db } from "../core/db";
import { ActionBar } from "../shell/frame";
import { About, type AnyDef } from "../templates/common";
import { Button, Card, Segmented } from "../ui/kit";
import { typingStats } from "./learn/model";

const PASSAGES = [
  "The ferry left at seven, as it always did, and the gulls followed it out past the harbour wall. On deck a man was reading yesterday's paper while his dog watched the water. Nobody spoke much. The island came up slowly out of the mist, first the lighthouse, then the white houses, then the long beach where the children were already running.",
  "To make good bread you need flour, water, salt, yeast and time. Most people rush the last one. Let the dough rise slowly in a cool kitchen and it will taste of wheat rather than of yeast. Shape it gently, bake it hot, and wait until it has cooled before you cut it, however hard that is.",
  "A bicycle is one of the most efficient machines ever built. A rider turns about a hundred watts into steady forward motion, and on a flat road can cover twenty kilometres in an hour. It needs no fuel but breakfast, fits through narrow streets and can be carried up a flight of stairs.",
  "The library opened at nine. By ten every table by the windows was taken: students with laptops, an old man doing the crossword, a woman sketching the plane trees in the square outside. The only sounds were pages turning, keys tapping and, now and then, the soft thud of a book being put back on a trolley.",
  "Clouds form when warm, moist air rises and cools. The water vapour condenses on tiny particles of dust or salt, making droplets far too small to fall. Millions of them together scatter sunlight in every direction, which is why clouds look white, until they grow thick enough to block the light and turn grey.",
  "Learning to touch type takes about a month of short daily practice. Keep your fingers on the home row, look at the screen rather than the keys, and favour accuracy over speed. Speed comes on its own once your hands stop hunting for letters, and mistakes are far slower to fix than to avoid.",
];
const KEY = "typing:best";

export default function TypingTest({ def }: { def: AnyDef }) {
  const [secs, setSecs] = useState(60);
  const [pi, setPi] = useState(() => Math.floor(Math.random() * PASSAGES.length));
  const [typed, setTyped] = useState("");
  const [t0, setT0] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [best, setBest] = useState<number | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const target = PASSAGES[pi]!;

  const elapsed = t0 === null ? 0 : Math.min(now - t0, secs * 1000);
  const over = t0 !== null && (elapsed >= secs * 1000 || typed.length >= target.length);
  const stats = useMemo(() => typingStats(target, typed, elapsed), [target, typed, elapsed]);

  useEffect(() => {
    db.setting(KEY).then(
      (v) => v && setBest(Number(v)),
      () => {},
    );
  }, []);
  /** At the end of a test (time up or passage finished): keep the score if it is the best yet. */
  const finish = (text: string, ms: number) => {
    if (ms < 5000) return;
    const net = typingStats(target, text, ms).net;
    setBest((b) => {
      if (b !== null && b >= net) return b;
      void db.setSetting(KEY, String(net));
      return net;
    });
  };
  const typedNow = useRef("");
  useEffect(() => {
    if (t0 === null || over) return;
    const id = setInterval(() => {
      const t = performance.now();
      setNow(t);
      if (t - t0 >= secs * 1000) finish(typedNow.current, secs * 1000);
    }, 200);
    return () => clearInterval(id);
    // finish only reads the passage, which can't change mid-test
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t0, over, secs]);

  const reset = (next = pi) => {
    setPi(next);
    setTyped("");
    typedNow.current = "";
    setT0(null);
    setNow(0);
    area.current?.focus();
  };
  const onType = (v: string) => {
    if (over) return;
    const t = performance.now();
    if (t0 === null) setT0(t);
    setNow(t);
    const text = v.slice(0, target.length);
    typedNow.current = text;
    setTyped(text);
    if (t0 !== null && text.length >= target.length) finish(text, t - t0);
  };

  return (
    <>
      <main className="main screen" style={{ paddingBottom: 160 }}>
        <About def={def} />
        <Segmented<number>
          label="Length"
          value={secs}
          choices={[
            [30, "30 s"],
            [60, "1 min"],
            [120, "2 min"],
          ]}
          onChange={(v) => {
            setSecs(v);
            reset();
          }}
          disabled={t0 !== null && !over}
        />
        <Card>
          <p aria-hidden="true" style={{ fontSize: 20, lineHeight: "32px", margin: 0 }}>
            {[...target].map((ch, i) => (
              <span
                key={i}
                style={{
                  color: i < typed.length ? "var(--ink)" : "var(--ink3)",
                  background:
                    i < typed.length && typed[i] !== ch
                      ? "var(--p-rose)"
                      : i === typed.length
                        ? "var(--hl)"
                        : undefined,
                  borderRadius: 2,
                }}
              >
                {ch}
              </span>
            ))}
          </p>
          <label className="field" style={{ marginTop: 16 }}>
            <span className="vh">Type the passage</span>
            <textarea
              ref={area}
              className="input"
              rows={4}
              value={typed}
              onChange={(e) => onType(e.target.value)}
              onPaste={(e) => e.preventDefault()}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              readOnly={over}
              placeholder="Start typing: the clock starts with your first key"
              aria-label={`Type this: ${target}`}
            />
          </label>
        </Card>
        <Card className="result">
          <p className="big num" aria-live={over ? "polite" : "off"}>
            {stats.net} WPM
          </p>
          <p className="what num">
            {over ? "Done. " : ""}
            {Math.max(0, Math.ceil(secs - elapsed / 1000))} s left · {stats.accuracy}% accurate · {stats.errors} mistake
            {stats.errors === 1 ? "" : "s"} · {stats.gross} raw WPM
            {best !== null ? ` · best ${best} WPM` : ""}
          </p>
        </Card>
      </main>
      <ActionBar>
        <Button onClick={() => reset()}>Restart</Button>
        <Button variant="primary" grow onClick={() => reset((pi + 1) % PASSAGES.length)}>
          New passage
        </Button>
      </ActionBar>
    </>
  );
}
