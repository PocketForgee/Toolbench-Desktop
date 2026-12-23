// Every tool that takes some files, grouped, with a search: "Open with" in the Windows app and "Find a tool" in the
// small window behind Explorer's right-click menu. The list is the one Explorer's menu reads.
import { useState, type KeyboardEvent } from "react";
import menu from "../../crates/explorer-menu/menu.tsv?raw";
import { byId, hue } from "../core/catalog";
import { anyFileTools, extOf, toolsFor } from "../core/explorer";
import type { PickedFile } from "../core/files";
import { lookOf } from "../design/toolIcon";
import { Card, Empty, List, ListRow, Section } from "../ui/kit";

export function FindTool({ files, onPick }: { files: PickedFile[]; onPick(id: string): void }) {
  const [q, setQ] = useState("");
  const [groups] = useState(() => {
    const fit = toolsFor(menu, [...new Set(files.map((f) => extOf(f.name)))], files.length);
    return fit.length ? fit : anyFileTools(menu, files.length);
  });
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = groups
    .map(([g, list]) => [g, list.filter((t) => words.every((w) => t.title.toLowerCase().includes(w)))] as const)
    .filter(([, list]) => list.length);
  /** Down from the search into the list, and up again. */
  const move = (e: KeyboardEvent<HTMLElement>) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!by) return;
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>("input, button.row")];
    e.preventDefault();
    all[Math.max(0, Math.min(all.indexOf(document.activeElement as HTMLElement) + by, all.length - 1))]?.focus();
  };
  return (
    <div className="findtool" onKeyDown={move}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const top = hits[0]?.[1][0];
          if (top) onPick(top.id);
        }}
      >
        <input
          className="field"
          type="search"
          autoFocus
          aria-label="Search tools for this file"
          placeholder="Search tools for this file"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </form>
      {hits.map(([g, list]) => (
        <Section key={g} title={g}>
          <Card>
            <List>
              {list.map((t) => {
                const tool = byId.get(t.id);
                return (
                  <li key={t.id}>
                    <ListRow
                      icon={tool && lookOf(tool).icon}
                      tint={tool && hue(tool.category)}
                      title={t.title}
                      onClick={() => onPick(t.id)}
                    />
                  </li>
                );
              })}
            </List>
          </Card>
        </Section>
      ))}
      {!hits.length && <Empty title={`No tool for this file matches “${q}”`}>Try a shorter word</Empty>}
    </div>
  );
}
