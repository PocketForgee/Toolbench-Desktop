import { type ToolDef } from "../../core/types";
import { parseJson, schemaOf } from "../_lib/jsonx";

type Opt = { title: string };

const def: ToolDef<string, string, Opt> = {
  id: "json-schema-generator",
  name: "JSON Schema Generator",
  category: "Data",
  template: "converter",
  keywords: [
    "json schema from json",
    "generate json schema",
    "infer schema",
    "json schema draft 2020",
    "schema from sample",
  ],
  io: { in: "json", out: "json" },
  platforms: ["windows", "android"],
  about:
    "Make a JSON Schema (draft 2020-12) from a sample: types, required keys, nested objects and lists, and formats like date-time, email and URI that every sample value matches.",
  options: {
    defaults: { title: "" },
    fields: [{ key: "title", label: "Title", type: "text", placeholder: "Optional" }],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const s = {
      $schema: "https://json-schema.org/draft/2020-12/schema",
      ...(o.title.trim() ? { title: o.title.trim() } : {}),
      ...schemaOf([parseJson(text)]),
    };
    return JSON.stringify(s, null, 2);
  },
  examples: [
    {
      name: "object with formats",
      input: '{"id":1,"email":"a@b.co","when":"2026-05-01T10:00:00Z","tags":["x"]}',
      expect: (o) => {
        const s = JSON.parse(o);
        return (
          s.type === "object" &&
          s.properties.id.type === "integer" &&
          s.properties.email.format === "email" &&
          s.properties.when.format === "date-time" &&
          s.properties.tags.items.type === "string" &&
          s.required.length === 4
        );
      },
    },
    {
      name: "edge: keys missing from some items are optional",
      input: '[{"a":1,"b":2},{"a":1.5}]',
      expect: (o) => {
        const s = JSON.parse(o);
        return JSON.stringify(s.items.required) === '["a"]' && s.items.properties.a.type === "number";
      },
    },
    { name: "invalid: not JSON", input: "nope", error: "isn't valid JSON" },
  ],
};
export default def;
