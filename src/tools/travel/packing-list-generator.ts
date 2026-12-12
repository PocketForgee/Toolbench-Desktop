import { ToolError, type ToolDef } from "../../core/types";
import { num } from "../_lib/calc";

type Opt = {
  kind: string;
  days: number;
  weather: string;
  laundry: boolean;
  abroad: boolean;
  kids: boolean;
  carryOn: boolean;
};

const EXTRA: Record<string, [string, string[]]> = {
  beach: [
    "Beach",
    ["Swimsuit (2)", "Sunscreen SPF 30+", "Sunglasses", "Hat", "Flip-flops", "Beach towel", "After-sun lotion"],
  ],
  city: [
    "City",
    ["Comfortable walking shoes", "Day bag", "Power bank", "Offline maps downloaded", "Reusable water bottle"],
  ],
  business: [
    "Business",
    [
      "Suit or blazer",
      "Formal shoes",
      "Ties or accessories",
      "Laptop and charger",
      "Business cards",
      "Presentation on a USB stick",
    ],
  ],
  hiking: [
    "Hiking and camping",
    [
      "Hiking boots",
      "Rain jacket",
      "Backpack",
      "Headlamp and batteries",
      "First-aid kit",
      "Water bottle or bladder",
      "Insect repellent",
      "Map and compass",
      "Tent, sleeping bag and mat",
    ],
  ],
  ski: [
    "Snow",
    [
      "Ski jacket and trousers",
      "Thermal base layers",
      "Gloves",
      "Beanie",
      "Goggles",
      "Wool socks",
      "Lip balm with SPF",
    ],
  ],
};

// Clothes scale with the days, capped at a week's worth when you can do laundry (5 with carry-on only): one top a
// day, a bottom every two days, underwear and socks for each day plus one. Check: 5 days at the beach → 6 underwear,
// 5 tops, swimsuits and sunscreen; abroad adds passport and plug adapter.
const def: ToolDef<null, string, Opt> = {
  id: "packing-list-generator",
  name: "Packing List Generator",
  category: "Travel",
  template: "generator",
  keywords: [
    "packing list",
    "travel checklist",
    "what to pack",
    "vacation packing",
    "luggage checklist",
    "trip essentials",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A ticked packing checklist for your trip: clothes counted for the number of days, plus what the kind of trip, weather and travelling with kids or abroad need.",
  options: {
    defaults: { kind: "city", days: 5, weather: "mild", laundry: false, abroad: false, kids: false, carryOn: false },
    fields: [
      { key: "kind", label: "Trip", type: "select", choices: Object.entries(EXTRA).map(([k, v]) => [k, v[0]]) },
      { key: "days", label: "Days", type: "number", min: 1, max: 90, step: 1 },
      {
        key: "weather",
        label: "Weather",
        type: "segmented",
        choices: [
          ["hot", "Hot"],
          ["mild", "Mild"],
          ["cold", "Cold"],
          ["rain", "Rainy"],
        ],
      },
      { key: "laundry", label: "Can do laundry", type: "toggle" },
      { key: "carryOn", label: "Carry-on only", type: "toggle" },
      { key: "abroad", label: "Going abroad", type: "toggle" },
      { key: "kids", label: "With children", type: "toggle" },
    ],
  },
  async run(_, o) {
    if (!Object.hasOwn(EXTRA, o.kind)) throw new ToolError("Pick a kind of trip.");
    const days = num(o.days, "Days", 1, 90);
    const n = Math.min(days, o.laundry === true || o.carryOn === true ? (o.carryOn === true ? 5 : 7) : days);
    const box = (s: string) => `☐ ${s}`;
    const groups: [string, string[]][] = [
      [
        "Documents and money",
        [
          "ID",
          "Tickets and bookings (offline copies)",
          "Cards and some cash",
          "Travel insurance details",
          ...(o.abroad === true
            ? ["Passport (6+ months valid)", "Visa if needed", "Plug adapter", "Local currency"]
            : []),
        ],
      ],
      [
        "Clothes",
        [
          `${n + 1} × underwear`,
          `${n + 1} × socks`,
          `${n} × tops`,
          `${Math.max(1, Math.ceil(n / 2))} × trousers, shorts or skirts`,
          "Sleepwear",
          ...(o.weather === "cold"
            ? ["Warm jacket", "Jumper", "Scarf and gloves"]
            : o.weather === "rain"
              ? ["Rain jacket", "Umbrella", "Waterproof shoes"]
              : o.weather === "hot"
                ? ["Light breathable clothes", "Sun hat"]
                : ["Light jacket"]),
        ],
      ],
      [
        "Toiletries",
        [
          "Toothbrush and toothpaste",
          "Deodorant",
          "Shampoo and soap",
          "Medicines and prescriptions",
          ...(o.carryOn === true ? ["Liquids in 100 ml bottles, in a clear bag"] : []),
        ],
      ],
      ["Tech", ["Phone and charger", "Power bank", "Earphones"]],
      EXTRA[o.kind]!,
      ...(o.kids === true
        ? ([
            ["Kids", ["Snacks", "Favourite toy or book", "Spare clothes in the day bag", "Wipes", "Child medicines"]],
          ] as [string, string[]][])
        : []),
    ];
    return groups.map(([h, items]) => `${h}\n${items.map(box).join("\n")}`).join("\n\n");
  },
  examples: [
    {
      name: "5 days at the beach",
      input: null,
      opts: { kind: "beach" },
      expect: (s) => s.includes("☐ 6 × underwear") && s.includes("☐ 5 × tops") && s.includes("☐ Swimsuit (2)"),
    },
    {
      name: "abroad",
      input: null,
      opts: { abroad: true },
      expect: (s) => s.includes("Passport") && s.includes("Plug adapter"),
    },
    {
      name: "edge: 14 days with laundry",
      input: null,
      opts: { days: 14, laundry: true, kids: true },
      expect: (s) => s.includes("☐ 8 × underwear") && s.includes("Kids\n"),
    },
    { name: "invalid: unknown trip", input: null, opts: { kind: "moon" }, error: "kind of trip" },
  ],
};
export default def;
