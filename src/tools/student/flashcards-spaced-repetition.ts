import type { ToolDef } from "../../core/types";

// A studio: src/studios/Flashcards.tsx, scheduling in src/studios/learn/model.ts (tested in tests/learn.test.ts).
const def: ToolDef<null, null, Record<string, never>> = {
  id: "flashcards-spaced-repetition",
  name: "Flashcards (spaced repetition)",
  category: "Student",
  template: "studio",
  studio: () => import("../../studios/Flashcards"),
  keywords: ["flashcards", "spaced repetition", "sm-2", "study cards", "anki alternative", "memorize vocabulary"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Make decks by pasting front | back lines (or columns from a spreadsheet), then study the cards that are due. Again, Hard, Good or Easy sets when each card comes back, using the SM-2 schedule. Decks stay on this device.",
  run: async () => null,
  examples: [
    { name: "Paste 'hablar | to speak' and 'comer | to eat' into a new deck: two cards, both due now", input: null },
    { name: "Study: Show answer, then Good: the card comes back in 1 day, then 6, then about 15", input: null },
    { name: "edge: Again brings a card back in 10 minutes and edits keep each card's history", input: null },
  ],
};
export default def;
