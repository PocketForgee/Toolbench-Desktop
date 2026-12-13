import { ToolError, type ToolDef } from "../../core/types";
import { uuid } from "./uuid-generator";
import { int, randomIndex } from "../_lib/random";

// Names from many countries, so test data doesn't look like one place.
const FIRST =
  "Aarav Priya Wei Mei Hiroshi Yuki Fatima Omar Amara Kwame Sofia Mateo Lucía Diego Olga Ivan Emma Liam Noah Ava Chloé Lukas Anna Lars Ingrid Ahmed Leila Chen Ji-woo Minh Thandiwe Tomás Isabela Arjun Nadia Kofi Sara Yusuf Elena Rafael".split(
    " ",
  );
const LAST =
  "Sharma Patel Wang Li Tanaka Sato Khan Haddad Okafor Mensah García Rodríguez Silva Santos Ivanova Petrov Smith Johnson Müller Schmidt Rossi Bianchi Dubois Martin Jensen Nielsen Kim Park Nguyen Tran Dlamini Kowalski Novak Ali Hassan Costa Ferreira Mehta Singh Ochieng".split(
    " ",
  );
const CITIES: [string, string][] = [
  ["Mumbai", "India"],
  ["Bengaluru", "India"],
  ["Tokyo", "Japan"],
  ["Seoul", "South Korea"],
  ["Lagos", "Nigeria"],
  ["Nairobi", "Kenya"],
  ["Cairo", "Egypt"],
  ["São Paulo", "Brazil"],
  ["Mexico City", "Mexico"],
  ["Toronto", "Canada"],
  ["New York", "United States"],
  ["Chicago", "United States"],
  ["London", "United Kingdom"],
  ["Berlin", "Germany"],
  ["Paris", "France"],
  ["Madrid", "Spain"],
  ["Rome", "Italy"],
  ["Stockholm", "Sweden"],
  ["Warsaw", "Poland"],
  ["Istanbul", "Turkey"],
  ["Dubai", "United Arab Emirates"],
  ["Jakarta", "Indonesia"],
  ["Hanoi", "Vietnam"],
  ["Sydney", "Australia"],
  ["Auckland", "New Zealand"],
  ["Cape Town", "South Africa"],
  ["Lima", "Peru"],
];
const WORDS =
  "alpha bright cedar delta ember field granite harbor iris juniper kestrel lumen meadow north orbit pine quartz river summit tide umber valley willow yarrow zenith".split(
    " ",
  );
const pick = <T>(a: T[]) => a[randomIndex(a.length)]!;
const between = (a: number, b: number) => a + randomIndex(b - a + 1);
const ascii = (s: string) => s.normalize("NFKD").replace(/[^\w]/g, "").toLowerCase();

type Row = Record<string, unknown>;
type Gen = (i: number, row: Row) => unknown;

const TYPES: Record<string, Gen> = {
  id: (i) => i + 1,
  uuid: () => uuid("4"),
  first: (_, r) => (r._first ??= pick(FIRST)),
  last: (_, r) => (r._last ??= pick(LAST)),
  name: (i, r) => `${TYPES.first!(i, r) as string} ${TYPES.last!(i, r) as string}`,
  // example.com/.org/.net are reserved for documentation (RFC 2606): never a real inbox.
  email: (i, r) =>
    `${ascii(TYPES.first!(i, r) as string)}.${ascii(TYPES.last!(i, r) as string)}@${pick(["example.com", "example.org", "example.net"])}`,
  username: (i, r) => `${ascii(TYPES.first!(i, r) as string)}${between(1, 999)}`,
  // 555-01xx numbers are set aside for fiction in North America.
  phone: () => `+1-555-01${String(between(0, 99)).padStart(2, "0")}`,
  city: (_, r) => ((r._city ??= pick(CITIES)) as [string, string])[0],
  country: (_, r) => ((r._city ??= pick(CITIES)) as [string, string])[1],
  company: () =>
    `${pick(WORDS)[0]!.toUpperCase()}${pick(WORDS).slice(1)} ${pick(["Labs", "Systems", "Foods", "Logistics", "Studio", "Health", "Energy", "Bank"])}`,
  url: () => `https://${pick(WORDS)}.example.com`,
  date: () => new Date(Date.now() - between(0, 3 * 365) * 86_400_000).toISOString().slice(0, 10),
  datetime: () => new Date(Date.now() - between(0, 3 * 365 * 86_400) * 1000).toISOString().replace(/\.\d+Z$/, "Z"),
  int: () => between(0, 1000),
  age: () => between(18, 90),
  float: () => Math.round(randomIndex(1_000_000)) / 1000,
  price: () => between(99, 99_999) / 100,
  bool: () => randomIndex(2) === 1,
  word: () => pick(WORDS),
  tags: () => [...new Set(Array.from({ length: between(1, 3) }, () => pick(WORDS)))],
  sentence: () => {
    const s = Array.from({ length: between(5, 10) }, () => pick(WORDS)).join(" ");
    return s[0]!.toUpperCase() + s.slice(1) + ".";
  },
  color: () => "#" + Array.from({ length: 3 }, () => randomIndex(256).toString(16).padStart(2, "0")).join(""),
  ip: () => `192.0.2.${between(1, 254)}`, // TEST-NET-1, documentation only
};

/** Type from "name:type", or guessed from the name. */
function typeOf(field: string): [string, string] {
  const [name, t] = field.split(":").map((x) => x.trim()) as [string, string | undefined];
  if (t) {
    if (!Object.hasOwn(TYPES, t))
      throw new ToolError(`“${t}” isn't a type. Use one of: ${Object.keys(TYPES).join(", ")}.`);
    return [name, t];
  }
  const n = name.toLowerCase().replace(/[^a-z]/g, "");
  const guess =
    Object.keys(TYPES).find((k) => n === k) ??
    (/^(firstname|given)/.test(n)
      ? "first"
      : /^(lastname|surname|family)/.test(n)
        ? "last"
        : /(fullname|author|owner)$/.test(n)
          ? "name"
          : /mail/.test(n)
            ? "email"
            : /(phone|mobile|tel)/.test(n)
              ? "phone"
              : /^(is|has)|active|enabled|verified/.test(n)
                ? "bool"
                : /(at|time)$/.test(n)
                  ? "datetime"
                  : /(date|day|birthday|dob)$/.test(n)
                    ? "date"
                    : /(price|amount|cost|total|salary)/.test(n)
                      ? "price"
                      : /(count|qty|quantity|number|score|rank)/.test(n)
                        ? "int"
                        : /(url|website|link)/.test(n)
                          ? "url"
                          : /(description|bio|comment|note|summary|title)/.test(n)
                            ? "sentence"
                            : /(guid|uuid)$/.test(n)
                              ? "uuid"
                              : /id$/.test(n)
                                ? "int"
                                : "word");
  return [name, guess];
}

/** Fake records for a field list like "id, name, email, price:price". Shared with the mock CSV and data tools. */
export function mockRows(fields: unknown, count: number): Row[] {
  const spec = (typeof fields === "string" ? fields : "")
    .split(",")
    .map((f) => f.trim())
    .filter(Boolean)
    .map(typeOf)
    .filter(([name]) => name);
  if (!spec.length) throw new ToolError("List at least one field, like: id, name, email.");
  return Array.from({ length: count }, (_, i) => {
    const scratch: Row = {};
    // Null prototype: a field called "__proto__" is just a field.
    const row: Row = Object.create(null);
    for (const [name, t] of spec) row[name] = TYPES[t]!(i, scratch);
    return row;
  });
}
export const MOCK_TYPES = Object.keys(TYPES);

type Opt = { fields: string; count: number; format: "array" | "ndjson" };

const def: ToolDef<null, string, Opt> = {
  id: "mock-json-generator",
  name: "Mock JSON Generator",
  category: "Developer",
  template: "generator",
  keywords: ["mock data", "fake data", "test data", "json generator", "dummy json", "seed data", "faker"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Realistic fake records as JSON. List the fields; types are guessed from the names, or set with name:type. Emails and phones use addresses reserved for examples.",
  options: {
    defaults: { fields: "id, name, email, city, country, active, created_at", count: 5, format: "array" },
    fields: [
      {
        key: "fields",
        label: "Fields",
        type: "text",
        placeholder: "id, name, email, price, tags:tags",
        hint: "Types: " + Object.keys(TYPES).join(", "),
      },
      { key: "count", label: "Records", type: "number", min: 1, max: 1000 },
      {
        key: "format",
        label: "As",
        type: "segmented",
        choices: [
          ["array", "JSON array"],
          ["ndjson", "JSON lines"],
        ],
      },
    ],
  },
  async run(_, o) {
    const rows = mockRows(o.fields, int(o.count, 1, 1000, 5));
    return o.format === "ndjson" ? rows.map((r) => JSON.stringify(r)).join("\n") : JSON.stringify(rows, null, 2);
  },
  examples: [
    {
      name: "default users",
      input: null,
      expect: (s) => {
        const rows = JSON.parse(s);
        const r = rows[0];
        return (
          rows.length === 5 &&
          r.id === 1 &&
          /^\S+ \S+$/.test(r.name) &&
          r.email === `${ascii(r.name.split(" ")[0])}.${ascii(r.name.split(" ")[1])}@${r.email.split("@")[1]}` &&
          /^example\.(com|org|net)$/.test(r.email.split("@")[1]) &&
          CITIES.some(([c, k]) => c === r.city && k === r.country) &&
          typeof r.active === "boolean" &&
          /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(r.created_at)
        );
      },
    },
    {
      name: "edge: explicit types as JSON lines",
      input: null,
      opts: { fields: "sku:uuid, price, tags:tags, qty", count: 3, format: "ndjson" },
      expect: (s) =>
        s.split("\n").length === 3 &&
        s.split("\n").every((l) => {
          const r = JSON.parse(l);
          return (
            /^[0-9a-f-]{36}$/.test(r.sku) &&
            typeof r.price === "number" &&
            Array.isArray(r.tags) &&
            Number.isInteger(r.qty)
          );
        }),
    },
    { name: "invalid: an unknown type", input: null, opts: { fields: "x:banana" }, error: "isn't a type" },
    { name: "invalid: no fields", input: null, opts: { fields: " , " }, error: "at least one field" },
  ],
};
export default def;
