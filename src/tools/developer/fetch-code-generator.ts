import { requestTool, toFetch } from "../_lib/http";

export default requestTool({
  id: "fetch-code-generator",
  name: "fetch() Code Generator",
  keywords: ["fetch code", "javascript fetch", "fetch post json", "browser request", "node fetch", "api call js"],
  about:
    "Writes the JavaScript fetch() call for a request: method, headers and a JSON body turned into JSON.stringify. Works in browsers, Node 18+, Deno and Bun.",
  emit: toFetch,
  examples: [
    {
      name: "a JSON POST",
      input: null,
      expect: (o) =>
        o.startsWith('const res = await fetch("https://api.example.com/v1/items", {\n  method: "POST",') &&
        o.includes('"Content-Type": "application/json"') &&
        o.includes('body: JSON.stringify({\n    "name": "pen",\n    "qty": 2\n  }),'),
    },
    {
      name: "edge: a GET drops the body",
      input: null,
      opts: { method: "GET", headers: "Accept: application/json" },
      expect:
        'const res = await fetch("https://api.example.com/v1/items", {\n  headers: {\n    "Accept": "application/json",\n  },\n});\nconsole.log(res.status, await res.text());',
    },
    { name: "invalid: not a web URL", input: null, opts: { url: "ftp://x.io/a" }, error: "http://" },
  ],
});
