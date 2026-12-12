// One definition for every factor-table converter (length, pressure, land area…).
import type { Category, Example, ToolDef } from "../../core/types";
import { ToolError } from "../../core/types";
import type { ConvertInput } from "../../templates/Converter";
import { convert, UNITS } from "./units";

export const groupsOf = (keys: string[]) =>
  Object.fromEntries(
    keys.map((k) => [
      k,
      { label: UNITS[k]!.label, units: Object.entries(UNITS[k]!.units).map(([u, [l]]) => [u, l] as [string, string]) },
    ]),
  );

export async function convertChecked({ group, value, from, to }: ConvertInput) {
  if (!Number.isFinite(value)) throw new ToolError("Enter a number, like 12.5.");
  const r = convert(group, value, from, to);
  if (r == null) throw new ToolError("Pick units from the same measure.");
  if (group === "temperature" && convert(group, value, from, "K")! < -1e-9)
    throw new ToolError("That is colder than absolute zero.");
  return r;
}

export function unitTool(t: {
  id: string;
  name: string;
  category: Category;
  groups: string[];
  about: string;
  keywords: string[];
  examples: Example<ConvertInput, number, Record<string, never>>[];
}): ToolDef<ConvertInput, number, Record<string, never>> {
  return {
    id: t.id,
    name: t.name,
    category: t.category,
    template: "converter",
    keywords: t.keywords,
    io: { in: "number", out: "number" },
    platforms: ["windows", "android"],
    about: t.about,
    converter: { groups: groupsOf(t.groups) },
    run: convertChecked,
    examples: t.examples,
  };
}

/** An example in the tools' own words: `value from` is `want to`, checked to 1 part in 10⁹. */
export function ex(
  name: string,
  value: number,
  from: string,
  to: string,
  want: number,
  groups: string[],
): Example<ConvertInput, number, Record<string, never>> {
  const group = groups.find((g) => Object.hasOwn(UNITS[g]!.units, from)) ?? groups[0]!;
  return {
    name,
    input: { group, value, from, to },
    expect: (o: unknown) => Math.abs((o as number) - want) <= 1e-9 * Math.max(1, Math.abs(want)),
  };
}
