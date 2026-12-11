import type { ToolDef } from "../../core/types";
import { parseCurl, toAxios, toFetch, toPython } from "../_lib/http";

type Opt = { to: "fetch" | "axios" | "python" };

const def: ToolDef<string, string, Opt> = {
  id: "curl-converter",
  name: "cURL Converter",
  category: "Developer",
  template: "converter",
  keywords: ["curl", "convert", "fetch", "axios", "python requests", "copy as curl", "http request"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Turns a curl command, such as a browser's Copy as cURL, into fetch, axios or Python requests code.",
  options: {
    defaults: { to: "fetch" },
    fields: [
      {
        key: "to",
        label: "Code",
        type: "segmented",
        choices: [
          ["fetch", "fetch"],
          ["axios", "axios"],
          ["python", "Python"],
        ],
      },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const r = parseCurl(text);
    return o.to === "axios" ? toAxios(r) : o.to === "python" ? toPython(r) : toFetch(r);
  },
  examples: [
    {
      name: "a JSON POST",
      input: `curl 'https://api.example.com/v1/items' \\\n  -H 'Authorization: Bearer t0k' \\\n  -H 'Content-Type: application/json' \\\n  --data-raw '{"name":"pen","qty":2}'`,
      expect:
        'const res = await fetch("https://api.example.com/v1/items", {\n  method: "POST",\n  headers: {\n    "Authorization": "Bearer t0k",\n    "Content-Type": "application/json",\n  },\n  body: JSON.stringify({\n    "name": "pen",\n    "qty": 2\n  }),\n});\nconsole.log(res.status, await res.text());',
    },
    {
      name: "edge: Python with basic auth and -G",
      input: "curl -sSL -G -u ana:pw https://x.io/search -d q=tea",
      opts: { to: "python" },
      expect:
        'import requests\n\nres = requests.get("https://x.io/search?q=tea", auth=("ana", "pw"))\nprint(res.status_code, res.text)',
    },
    {
      name: "edge: Windows cmd copy",
      input: 'curl ^"https://x.io/a^" ^\n  -H ^"accept: */*^"',
      opts: { to: "axios" },
      expect: (o) => o.includes('url: "https://x.io/a"') && o.includes('"accept": "*/*"'),
    },
    { name: "invalid: not curl", input: "wget https://x.io", error: "starts with curl" },
    { name: "invalid: open quote", input: "curl 'https://x.io", error: "never closed" },
  ],
};
export default def;
