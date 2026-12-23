// Flexbox Playground: change the container's and each item's flex settings and watch the boxes move; copy the CSS.
import { useState, type CSSProperties } from "react";
import { ActionBar } from "../../shell/frame";
import { About, copyText, type AnyDef } from "../../templates/common";
import { Button, Card, Section, Select } from "../../ui/kit";
import { PASTELS } from "../diagram/svg";
import { BOX, flexCss, ITEM, okBasis, type FlexBox, type FlexItem } from "./flex";

const OPTS: { key: keyof FlexBox; label: string; values: string[] }[] = [
  { key: "direction", label: "flex-direction", values: ["row", "row-reverse", "column", "column-reverse"] },
  { key: "wrap", label: "flex-wrap", values: ["nowrap", "wrap", "wrap-reverse"] },
  {
    key: "justify",
    label: "justify-content",
    values: ["flex-start", "center", "flex-end", "space-between", "space-around", "space-evenly"],
  },
  { key: "align", label: "align-items", values: ["stretch", "flex-start", "center", "flex-end", "baseline"] },
  {
    key: "content",
    label: "align-content",
    values: ["normal", "flex-start", "center", "flex-end", "space-between", "space-around", "stretch"],
  },
];

function Pick<T extends string>({
  label,
  value,
  values,
  onChange,
}: {
  label: string;
  value: T;
  values: T[];
  onChange(v: T): void;
}) {
  return (
    <label className="lf">
      <span className="mono" style={{ fontSize: 14 }}>
        {label}
      </span>
      <Select label={label} value={value} options={values.map((v) => [v, v])} onChange={onChange} />
    </label>
  );
}

export default function FlexboxPlayground({ def }: { def: AnyDef }) {
  const [box, setBox] = useState<FlexBox>(BOX);
  const [items, setItems] = useState<FlexItem[]>(() => Array.from({ length: 4 }, () => ({ ...ITEM })));
  const [sel, setSel] = useState(0);
  const it = items[sel] ?? items[0]!;
  const setIt = (p: Partial<FlexItem>) => setItems(items.map((x, i) => (i === sel ? { ...x, ...p } : x)));
  const css = flexCss(box, items);
  const flex: CSSProperties = {
    display: "flex",
    flexDirection: box.direction,
    flexWrap: box.wrap,
    justifyContent: box.justify,
    alignItems: box.align,
    alignContent: box.content,
    gap: box.gap,
    minHeight: 240,
    padding: 8,
    border: "2px dashed var(--color-line2)",
    borderRadius: 12,
    overflow: "auto",
  };
  return (
    <>
      <main className="main screen" style={{ paddingBottom: 160 }}>
        <About def={def} />
        <div style={flex} role="group" aria-label="Preview">
          {items.map((x, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={sel === i}
              aria-label={`Item ${i + 1}`}
              onClick={() => setSel(i)}
              style={{
                flex: `${x.grow} ${x.shrink} ${okBasis(x.basis) ? x.basis : "auto"}`,
                order: x.order,
                alignSelf: x.self,
                minWidth: 48,
                minHeight: 48,
                padding: `${8 + (i % 3) * 6}px 12px`,
                borderRadius: 8,
                background: PASTELS[i % PASTELS.length],
                color: "#2b2838",
                fontWeight: 600,
                outline: sel === i ? "3px solid var(--color-accent)" : undefined,
              }}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <div className="ws-side ws-even">
          <Section title="Container">
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 8 }}>
              {OPTS.map((o) => (
                <Pick
                  key={o.key}
                  label={o.label}
                  value={box[o.key] as string}
                  values={o.values}
                  onChange={(v) => setBox({ ...box, [o.key]: v })}
                />
              ))}
              <label className="lf">
                <span className="mono" style={{ fontSize: 14 }}>
                  gap: {box.gap}px
                </span>
                <input
                  type="range"
                  min={0}
                  max={48}
                  value={box.gap}
                  onChange={(e) => setBox({ ...box, gap: Number(e.target.value) })}
                />
              </label>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <Button
                disabled={items.length <= 1}
                onClick={() => (setItems(items.slice(0, -1)), setSel(Math.min(sel, items.length - 2)))}
              >
                Remove item
              </Button>
              <Button disabled={items.length >= 12} onClick={() => setItems([...items, { ...ITEM }])}>
                Add item
              </Button>
            </div>
          </Section>
          <Section title={`Item ${sel + 1}`}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8 }}>
              {(["grow", "shrink", "order"] as const).map((k) => (
                <label key={k} className="lf">
                  <span className="mono" style={{ fontSize: 14 }}>
                    {k === "order" ? "order" : `flex-${k}`}
                  </span>
                  <input
                    className="field num"
                    type="number"
                    min={k === "order" ? -10 : 0}
                    max={10}
                    value={it[k]}
                    onChange={(e) =>
                      setIt({
                        [k]: Math.max(k === "order" ? -10 : 0, Math.min(10, Math.round(Number(e.target.value)) || 0)),
                      })
                    }
                  />
                </label>
              ))}
              <label className="lf">
                <span className="mono" style={{ fontSize: 14 }}>
                  flex-basis
                </span>
                <input
                  className="field mono"
                  value={it.basis}
                  aria-invalid={!okBasis(it.basis)}
                  onChange={(e) => setIt({ basis: e.target.value })}
                />
              </label>
              <Pick
                label="align-self"
                value={it.self}
                values={["auto", "stretch", "flex-start", "center", "flex-end", "baseline"]}
                onChange={(v) => setIt({ self: v })}
              />
            </div>
          </Section>
          <Card>
            <pre className="mono out" style={{ margin: 0, fontSize: 13 }}>
              {css}
            </pre>
          </Card>
        </div>
      </main>
      <ActionBar>
        <Button onClick={() => (setBox(BOX), setItems(items.map(() => ({ ...ITEM }))))}>Reset</Button>
        <Button variant="primary" grow onClick={() => void copyText(css)}>
          Copy CSS
        </Button>
      </ActionBar>
    </>
  );
}
