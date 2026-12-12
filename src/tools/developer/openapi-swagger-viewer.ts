import { ToolError, type ToolDef } from "../../core/types";

type Opt = { detail: "summary" | "full" };
type Obj = Record<string, unknown>;

const METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"];
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** A short type for a schema: string, integer[], Pet, object. */
function typeName(s: unknown, root: Obj): string {
  if (!isObj(s)) return "any";
  if (typeof s.$ref === "string") return s.$ref.split("/").pop()!;
  if (s.type === "array") return `${typeName(s.items, root)}[]`;
  if (Array.isArray(s.enum)) return s.enum.map((e) => JSON.stringify(e)).join(" | ");
  for (const k of ["oneOf", "anyOf", "allOf"])
    if (Array.isArray(s[k]))
      return (s[k] as unknown[]).map((x) => typeName(x, root)).join(k === "allOf" ? " & " : " | ");
  const t = Array.isArray(s.type) ? s.type.join(" | ") : str(s.type) || (isObj(s.properties) ? "object" : "any");
  return s.format ? `${t} (${str(s.format)})` : t;
}

export async function readSpec(text: string): Promise<Obj> {
  let doc: unknown;
  try {
    doc = text.trimStart().startsWith("{")
      ? JSON.parse(text)
      : (await import("yaml")).parse(text, { maxAliasCount: 100 });
  } catch (e) {
    throw new ToolError(`This isn't valid JSON or YAML: ${(e as Error).message.split("\n")[0]}`);
  }
  if (!isObj(doc) || !(doc.openapi || doc.swagger))
    throw new ToolError("There's no openapi or swagger field, so this isn't an OpenAPI document.");
  return doc;
}

const def: ToolDef<string, string, Opt> = {
  id: "openapi-swagger-viewer",
  name: "OpenAPI / Swagger Viewer",
  category: "Developer",
  template: "text",
  keywords: ["openapi viewer", "swagger viewer", "api docs", "openapi yaml", "swagger json", "endpoints list"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Reads an OpenAPI 3 or Swagger 2 file (YAML or JSON) and lays out the API: servers, every endpoint by tag with its parameters, request body and responses, and the schemas.",
  options: {
    defaults: { detail: "full" },
    fields: [
      {
        key: "detail",
        label: "Show",
        type: "segmented",
        choices: [
          ["summary", "Endpoints only"],
          ["full", "Full detail"],
        ],
      },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const doc = await readSpec(text);
    const info = isObj(doc.info) ? doc.info : {};
    const out: string[] = [
      `${str(info.title) || "Untitled API"} ${str(info.version) && `v${str(info.version)}`}`.trim(),
    ];
    out.push(doc.openapi ? `OpenAPI ${String(doc.openapi)}` : `Swagger ${String(doc.swagger)}`);
    if (str(info.description)) out.push(str(info.description).trim());
    const servers = Array.isArray(doc.servers)
      ? doc.servers.filter(isObj).map((s) => str(s.url))
      : doc.host
        ? [`${Array.isArray(doc.schemes) ? doc.schemes[0] : "https"}://${str(doc.host)}${str(doc.basePath)}`]
        : [];
    if (servers.length) out.push(`Servers: ${servers.join(", ")}`);
    const groups = new Map<string, string[]>();
    let count = 0;
    const paths = isObj(doc.paths) ? doc.paths : {};
    for (const [path, item] of Object.entries(paths)) {
      if (!isObj(item)) continue;
      const shared = Array.isArray(item.parameters) ? item.parameters : [];
      for (const m of METHODS) {
        const op = item[m];
        if (!isObj(op)) continue;
        count++;
        const tag = Array.isArray(op.tags) && typeof op.tags[0] === "string" ? op.tags[0] : "Other";
        const lines = [
          `${m.toUpperCase().padEnd(7)}${path}${op.summary ? `  ${str(op.summary)}` : ""}${op.deprecated ? "  (deprecated)" : ""}`,
        ];
        if (o.detail !== "summary") {
          const params = [...shared, ...(Array.isArray(op.parameters) ? op.parameters : [])].filter(isObj);
          for (const p of params) {
            const name = p.$ref
              ? str(p.$ref).split("/").pop()
              : `${str(p.name)} (${str(p.in)}${p.required ? ", required" : ""})`;
            lines.push(`         param ${name}: ${typeName(p.schema ?? p, doc)}`);
          }
          const body = isObj(op.requestBody) ? op.requestBody : undefined;
          if (body && isObj(body.content))
            for (const [mime, c] of Object.entries(body.content))
              lines.push(`         body ${mime}: ${typeName(isObj(c) ? c.schema : undefined, doc)}`);
          if (isObj(op.responses))
            for (const [code, r] of Object.entries(op.responses)) {
              const c = isObj(r) && isObj(r.content) ? Object.entries(r.content)[0] : undefined;
              const sch = c
                ? typeName(isObj(c[1]) ? c[1].schema : undefined, doc)
                : isObj(r) && r.schema
                  ? typeName(r.schema, doc)
                  : "";
              lines.push(`         ${code} ${isObj(r) ? str(r.description) : ""}${sch ? ` → ${sch}` : ""}`.trimEnd());
            }
        }
        groups.set(tag, [...(groups.get(tag) ?? []), lines.join("\n")]);
      }
    }
    out.push("", `${count} endpoint${count === 1 ? "" : "s"}`);
    for (const [tag, ops] of groups) out.push("", `## ${tag}`, ...ops);
    const schemas =
      isObj(doc.components) && isObj(doc.components.schemas)
        ? doc.components.schemas
        : isObj(doc.definitions)
          ? doc.definitions
          : {};
    if (Object.keys(schemas).length && o.detail !== "summary") {
      out.push("", "## Schemas");
      for (const [name, s] of Object.entries(schemas)) {
        const props = isObj(s) && isObj(s.properties) ? s.properties : {};
        const req = new Set(isObj(s) && Array.isArray(s.required) ? s.required : []);
        out.push(`${name}${Object.keys(props).length ? "" : `: ${typeName(s, doc)}`}`);
        for (const [p, ps] of Object.entries(props)) out.push(`  ${p}${req.has(p) ? "" : "?"}: ${typeName(ps, doc)}`);
      }
    }
    return out.join("\n");
  },
  examples: [
    {
      name: "a small pet store",
      input: `openapi: 3.0.3
info: { title: Pets, version: 1.0.0 }
servers: [{ url: https://api.example.com }]
paths:
  /pets:
    get:
      tags: [pets]
      summary: List pets
      parameters:
        - { name: limit, in: query, schema: { type: integer } }
      responses:
        "200": { description: OK, content: { application/json: { schema: { type: array, items: { $ref: "#/components/schemas/Pet" } } } } }
components:
  schemas:
    Pet: { type: object, required: [id], properties: { id: { type: integer }, name: { type: string } } }`,
      expect: (s) =>
        s.startsWith(
          "Pets v1.0.0\nOpenAPI 3.0.3\nServers: https://api.example.com\n\n1 endpoint\n\n## pets\nGET    /pets  List pets",
        ) &&
        s.includes("param limit (query): integer") &&
        s.includes("200 OK → Pet[]") &&
        s.endsWith("## Schemas\nPet\n  id: integer\n  name?: string"),
    },
    {
      name: "edge: Swagger 2 JSON, endpoints only",
      input:
        '{"swagger":"2.0","info":{"title":"Old","version":"2"},"host":"x.io","basePath":"/v1","paths":{"/a":{"post":{"summary":"Make"}}}}',
      opts: { detail: "summary" },
      expect: "Old v2\nSwagger 2.0\nServers: https://x.io/v1\n\n1 endpoint\n\n## Other\nPOST   /a  Make",
    },
    { name: "invalid: not OpenAPI", input: '{"a":1}', error: "isn't an OpenAPI document" },
  ],
};
export default def;
