// Settings → About → Licences, on Android only: the open-source software the app ships (src/data/licences.json, made by
// tools/licences.mjs). The list loads only when opened, so it costs nothing at start.
import { useState } from "react";
import { PLATFORM } from "../core/catalog";
import { fmtInt } from "../core/format";
import { BottomSheet, ListRow } from "../ui/kit";

type Lic = { name: string; version: string; licence: string; kind: string; only?: string };
const KIND: Record<string, string> = {
  native: "Native libraries",
  rust: "Rust crates",
  js: "JavaScript packages",
  font: "Fonts",
  data: "Icons",
};

export function LicencesRow() {
  const [list, setList] = useState<Lic[] | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <ListRow
        icon="book"
        title="Open-source licences"
        sub="The software this app is built with"
        chev
        onClick={() => {
          setOpen(true);
          if (!list)
            void import("../data/licences.json").then((m) =>
              setList((m.default as Lic[]).filter((x) => !x.only || x.only === PLATFORM)),
            );
        }}
      />
      <BottomSheet open={open} onClose={() => setOpen(false)} title="Open-source licences">
        {!list ? (
          <p className="what">Loading…</p>
        ) : (
          <>
            <p className="what">
              {fmtInt(list.length)} components. FFmpeg and LAME are LGPL and are shipped as separate libraries, so they
              can be replaced; their source is at ffmpeg.org and lame.sourceforge.io.
            </p>
            {Object.entries(KIND).map(([k, title]) => {
              const rows = list.filter((x) => x.kind === k);
              return (
                rows.length > 0 && (
                  <section key={k}>
                    <h3>
                      {title} ({rows.length})
                    </h3>
                    <ul className="list">
                      {rows.map((x) => (
                        <li key={`${x.name}@${x.version}`} className="kv">
                          <span>
                            {x.name} <small className="what num">{x.version}</small>
                          </span>
                          <span>{x.licence}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )
              );
            })}
          </>
        )}
      </BottomSheet>
    </>
  );
}
