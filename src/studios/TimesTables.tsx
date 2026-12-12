// Times tables practice: pick the tables, answer as fast as you can; a miss comes back once at the end.
import { useEffect, useRef, useState } from "react";
import { ActionBar } from "../shell/frame";
import { About, type AnyDef } from "../templates/common";
import { Button, Card, Section, Segmented } from "../ui/kit";
import { makeQuiz, type Q } from "./learn/model";

const TABLES = Array.from({ length: 19 }, (_, i) => i + 2);

export default function TimesTables({ def }: { def: AnyDef }) {
  const [tables, setTables] = useState<number[]>([2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const [upTo, setUpTo] = useState(12);
  const [count, setCount] = useState(20);
  const [quiz, setQuiz] = useState<Q[] | null>(null);
  const [i, setI] = useState(0);
  const [answer, setAnswer] = useState("");
  const [missed, setMissed] = useState<Q[]>([]);
  const [right, setRight] = useState(0);
  const [wrong, setWrong] = useState<string | null>(null);
  const [t0, setT0] = useState(0);
  const [took, setTook] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const q = quiz?.[i];
  const done = quiz !== null && i >= quiz.length;
  useEffect(() => {
    if (q) input.current?.focus();
  }, [q]);

  const start = () => {
    setQuiz(makeQuiz(tables, upTo, count));
    setI(0);
    setMissed([]);
    setRight(0);
    setWrong(null);
    setAnswer("");
    setT0(performance.now());
  };
  const next = (list: Q[]) => {
    setAnswer("");
    if (i + 1 >= list.length) setTook(performance.now() - t0);
    setI(i + 1);
  };
  const check = () => {
    if (!quiz || !q || answer.trim() === "") return;
    if (wrong) {
      setWrong(null);
      return next(quiz);
    }
    if (Number(answer) === q.a * q.b) {
      if (!q.retry) setRight(right + 1);
      return next(quiz);
    }
    setWrong(`${q.a} × ${q.b} = ${q.a * q.b}`);
    if (!q.retry) {
      setMissed([...missed, q]);
      setQuiz([...quiz, { ...q, retry: true }]);
    }
  };
  const toggle = (n: number) =>
    setTables(tables.includes(n) ? tables.filter((t) => t !== n) : [...tables, n].sort((a, b) => a - b));

  return (
    <>
      <main className="main screen" style={{ paddingBottom: 160 }}>
        <About def={def} />
        {!quiz && (
          <Section title="Tables">
            <div className="chips" role="group" aria-label="Tables">
              {TABLES.map((n) => (
                <button
                  key={n}
                  type="button"
                  className="chip num"
                  aria-pressed={tables.includes(n)}
                  onClick={() => toggle(n)}
                >
                  {n}
                </button>
              ))}
            </div>
            <p className="what">Times 1 to</p>
            <Segmented<number>
              label="Times 1 to"
              value={upTo}
              choices={[
                [10, "10"],
                [12, "12"],
                [20, "20"],
              ]}
              onChange={setUpTo}
            />
            <p className="what">Questions</p>
            <Segmented<number>
              label="Questions"
              value={count}
              choices={[
                [10, "10"],
                [20, "20"],
                [50, "50"],
              ]}
              onChange={setCount}
            />
          </Section>
        )}
        {q && (
          <Card className="result">
            <p className="what num">
              {Math.min(i + 1, quiz!.length)} of {quiz!.length}
              {q.retry ? " · again" : ""}
            </p>
            <label className="big num" htmlFor="tt-answer" style={{ display: "block" }}>
              {q.a} × {q.b} =
            </label>
            <input
              id="tt-answer"
              ref={input}
              className="input num"
              inputMode="numeric"
              autoComplete="off"
              value={answer}
              onChange={(e) => setAnswer(e.target.value.replace(/\D/g, "").slice(0, 4))}
              onKeyDown={(e) => e.key === "Enter" && check()}
              style={{ fontSize: 32, height: 64, marginTop: 8 }}
              aria-describedby="tt-wrong"
            />
            <p id="tt-wrong" className="err-inline" role="alert" style={{ minHeight: 24 }}>
              {wrong ? `Not quite: ${wrong}` : ""}
            </p>
          </Card>
        )}
        {done && (
          <Card className="result">
            <p className="big num">
              {right} / {count}
            </p>
            <p className="what num">
              {(took / 1000).toFixed(1)} s, {(took / 1000 / quiz!.length).toFixed(1)} s a question
            </p>
            {missed.length > 0 && (
              <p className="what num">
                Practise these: {missed.map((m) => `${m.a} × ${m.b} = ${m.a * m.b}`).join(", ")}
              </p>
            )}
          </Card>
        )}
      </main>
      <ActionBar>
        {q ? (
          <>
            <Button onClick={() => setQuiz(null)}>Stop</Button>
            <Button variant="primary" grow onClick={check}>
              {wrong ? "Next" : "Check"}
            </Button>
          </>
        ) : (
          <>
            {done && <Button onClick={() => setQuiz(null)}>Change tables</Button>}
            <Button variant="primary" grow disabled={!tables.length} onClick={start}>
              {done ? "Go again" : "Start"}
            </Button>
          </>
        )}
      </ActionBar>
    </>
  );
}
