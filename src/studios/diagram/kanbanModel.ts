// Kanban Board: columns of cards and the moves between them.

export type Card = { id: string; text: string; color?: number };
export type Col = { id: string; name: string; cards: Card[]; limit?: number };
export type Board = { title: string; cols: Col[] };

let seq = 0;
export const kid = () => `k${Date.now().toString(36)}${(seq++).toString(36)}`;

export const blankBoard = (): Board => ({
  title: "",
  cols: ["To do", "Doing", "Done"].map((name) => ({ id: kid(), name, cards: [] })),
});

const mapCols = (b: Board, fn: (c: Col) => Col): Board => ({ ...b, cols: b.cols.map(fn) });

export const addCards = (b: Board, col: string, text: string): Board =>
  mapCols(b, (c) =>
    c.id === col
      ? {
          ...c,
          cards: [
            ...c.cards,
            ...text
              .split("\n")
              .map((t) => t.trim())
              .filter(Boolean)
              .slice(0, 200)
              .map((t) => ({ id: kid(), text: t })),
          ],
        }
      : c,
  );

export const editCard = (b: Board, id: string, patch: Partial<Card>): Board =>
  mapCols(b, (c) => ({ ...c, cards: c.cards.map((k) => (k.id === id ? { ...k, ...patch } : k)) }));

export const removeCard = (b: Board, id: string): Board =>
  mapCols(b, (c) => ({ ...c, cards: c.cards.filter((k) => k.id !== id) }));

/** Where a card is: column index and position. */
export function find(b: Board, id: string) {
  for (const [ci, c] of b.cols.entries()) {
    const ri = c.cards.findIndex((k) => k.id === id);
    if (ri >= 0) return { ci, ri };
  }
  return null;
}

/** Moves a card one column left or right (to the end of that column), or one place up or down. */
export function moveCard(b: Board, id: string, dc: -1 | 0 | 1, dr: -1 | 0 | 1): Board {
  const at = find(b, id);
  if (!at) return b;
  const cols = b.cols.map((c) => ({ ...c, cards: [...c.cards] }));
  const card = cols[at.ci]!.cards[at.ri]!;
  if (dc) {
    const to = at.ci + dc;
    if (to < 0 || to >= cols.length) return b;
    cols[at.ci]!.cards.splice(at.ri, 1);
    cols[to]!.cards.push(card);
  } else {
    const to = at.ri + dr;
    const list = cols[at.ci]!.cards;
    if (to < 0 || to >= list.length) return b;
    [list[at.ri], list[to]] = [list[to]!, list[at.ri]!];
  }
  return { ...b, cols };
}

export const addCol = (b: Board, name: string): Board => ({ ...b, cols: [...b.cols, { id: kid(), name, cards: [] }] });
export const renameCol = (b: Board, id: string, name: string): Board =>
  mapCols(b, (c) => (c.id === id ? { ...c, name } : c));
export const removeCol = (b: Board, id: string): Board => ({ ...b, cols: b.cols.filter((c) => c.id !== id) });
export function moveCol(b: Board, id: string, by: -1 | 1): Board {
  const i = b.cols.findIndex((c) => c.id === id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= b.cols.length) return b;
  const cols = [...b.cols];
  [cols[i], cols[j]] = [cols[j]!, cols[i]!];
  return { ...b, cols };
}

export const toMarkdown = (b: Board) =>
  [
    `# ${b.title || "Board"}`,
    ...b.cols.flatMap((c) => ["", `## ${c.name} (${c.cards.length})`, ...c.cards.map((k) => `- ${k.text}`)]),
  ].join("\n") + "\n";
