// To-Do and Checklist documents: the pure edits, the starter checklists, and text and PDF output.
import type { PdfDoc } from "../../core/pdfdoc";

export type Item = { id: string; text: string; done: boolean; due?: string; head?: boolean };
export type ItemList = { title: string; items: Item[] };

let seq = 0;
export const itemId = () => `${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Adds items from text: one per line; a line ending in ":" starts a section. */
export function addLines(l: ItemList, text: string): ItemList {
  const items = text
    .split("\n")
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 500)
    .map((t): Item =>
      t.endsWith(":")
        ? { id: itemId(), text: t.slice(0, -1), done: false, head: true }
        : { id: itemId(), text: t, done: false },
    );
  return { ...l, items: [...l.items, ...items] };
}

export const toggle = (l: ItemList, id: string): ItemList => ({
  ...l,
  items: l.items.map((i) => (i.id === id ? { ...i, done: !i.done } : i)),
});
export const edit = (l: ItemList, id: string, patch: Partial<Item>): ItemList => ({
  ...l,
  items: l.items.map((i) => (i.id === id ? { ...i, ...patch } : i)),
});
export const remove = (l: ItemList, id: string): ItemList => ({ ...l, items: l.items.filter((i) => i.id !== id) });
export const clearDone = (l: ItemList): ItemList => ({ ...l, items: l.items.filter((i) => i.head || !i.done) });
export const untickAll = (l: ItemList): ItemList => ({ ...l, items: l.items.map((i) => ({ ...i, done: false })) });

/** Moves an item one place up (-1) or down (1). */
export function move(l: ItemList, id: string, by: -1 | 1): ItemList {
  const i = l.items.findIndex((x) => x.id === id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= l.items.length) return l;
  const items = [...l.items];
  [items[i], items[j]] = [items[j]!, items[i]!];
  return { ...l, items };
}

export const progress = (l: ItemList) => {
  const tasks = l.items.filter((i) => !i.head);
  return { done: tasks.filter((i) => i.done).length, all: tasks.length };
};

/** Plain text: "[x] item", sections as headings. */
export const toText = (l: ItemList) =>
  [
    l.title,
    "",
    ...l.items.map((i) =>
      i.head ? `\n${i.text}` : `[${i.done ? "x" : " "}] ${i.text}${i.due ? ` (due ${i.due})` : ""}`,
    ),
  ]
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim() + "\n";

/** A printable page with tick boxes. */
export function toPdf(l: ItemList, name: string): PdfDoc {
  return {
    name,
    page: "a4",
    marginMm: 18,
    title: l.title,
    footer: "{page} / {pages}",
    blocks: [
      { type: "text", text: l.title || "Checklist", size: 20, bold: true, gap: 8 },
      ...l.items.map((i) =>
        i.head
          ? ({ type: "text", text: i.text, size: 13, bold: true, gap: 4 } as const)
          : ({
              type: "text",
              text: `${i.done ? "[x]" : "[  ]"}  ${i.text}${i.due ? `  (due ${i.due})` : ""}`,
              size: 12,
              gap: 3,
            } as const),
      ),
    ],
  };
}

/** Starter checklists for the Checklist Maker. */
export const TEMPLATES: Record<string, string> = {
  Packing:
    "Documents:\nPassport or ID\nTickets and bookings\nWallet and cards\nClothes:\nT-shirts\nTrousers or skirts\nUnderwear and socks\nSleepwear\nJacket\nToiletries:\nToothbrush and paste\nShampoo and soap\nDeodorant\nMedicines\nTech:\nPhone charger\nPower bank\nEarphones\nTravel adapter",
  "Moving house":
    "Before:\nBook movers or a van\nGive notice to landlord\nUpdate address with bank\nRedirect post\nBuy boxes and tape\nOn the day:\nRead the meters\nCheck every room is empty\nHand over keys\nAfter:\nSet up internet\nRegister with a local doctor\nUpdate ID and vehicle address",
  "New job":
    "Before day one:\nSign the offer letter\nSend ID and bank details\nPlan the commute\nFirst week:\nGet laptop and accounts\nMeet the team\nSet up payroll and benefits\nAsk about goals for 90 days",
  Party:
    "Two weeks before:\nPick a date and place\nSend invitations\nPlan the menu\nOne week before:\nBuy decorations\nMake a playlist\nOrder the cake\nOn the day:\nBuy ice and drinks\nSet up the room\nCharge the speaker",
  "Baby bag":
    "Nappies\nWipes\nChange mat\nSpare clothes\nBottles or formula\nMuslin cloth\nNappy cream\nSnacks and water\nToy",
  "Home cleaning":
    "Kitchen:\nWipe counters\nClean the hob\nEmpty the fridge of old food\nTake out the bins\nBathroom:\nScrub the toilet\nClean the sink and mirror\nWash the floor\nEverywhere:\nDust surfaces\nVacuum\nChange the bed sheets",
};
