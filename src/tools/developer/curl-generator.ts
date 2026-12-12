import { requestTool, toCurl } from "../_lib/http";

export default requestTool({
  id: "curl-generator",
  name: "cURL Generator",
  keywords: ["curl command", "build curl", "curl post json", "curl headers", "api request", "terminal http"],
  about:
    "Builds a curl command from a method, URL, headers and body, quoted so it pastes safely into bash, zsh or Git Bash.",
  emit: toCurl,
  examples: [
    {
      name: "a JSON POST",
      input: null,
      expect:
        "curl https://api.example.com/v1/items \\\n  -H 'Authorization: Bearer YOUR_TOKEN' \\\n  -H 'Content-Type: application/json' \\\n  --data-raw '{\"name\":\"pen\",\"qty\":2}'",
    },
    {
      name: "edge: DELETE, a quote in the body, no scheme",
      input: null,
      opts: { method: "DELETE", url: "x.io/notes/7", headers: "", body: "it's -H gone" },
      expect: "curl -X DELETE https://x.io/notes/7 \\\n  --data-raw 'it'\\''s -H gone'",
    },
    { name: "invalid: header without a colon", input: null, opts: { headers: "Accept json" }, error: "Name: value" },
  ],
});
