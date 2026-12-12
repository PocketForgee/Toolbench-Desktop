import { requestTool, toHttpie } from "../_lib/http";

export default requestTool({
  id: "httpie-command-generator",
  name: "HTTPie Command Generator",
  keywords: ["httpie", "http command", "httpie post json", "httpie headers", "api request terminal", "http cli"],
  about:
    "Builds an HTTPie command (http …). JSON fields become name=value or name:=number items; other bodies go with --raw.",
  emit: toHttpie,
  examples: [
    {
      name: "a JSON POST",
      input: null,
      expect: "http https://api.example.com/v1/items 'Authorization:Bearer YOUR_TOKEN' name=pen qty:=2",
    },
    {
      name: "edge: nested JSON, a value starting with @, PATCH",
      input: null,
      opts: { method: "PATCH", headers: "", body: '{"tags":["a"],"who":"@ana","ok":true}' },
      expect: `http PATCH https://api.example.com/v1/items 'tags:=["a"]' 'who:="@ana"' ok:=true`,
    },
    {
      name: "edge: a JSON array goes raw",
      input: null,
      opts: { headers: "", body: "[1,2]" },
      expect: "http https://api.example.com/v1/items Content-Type:application/json --raw '[1,2]'",
    },
    { name: "invalid: bad header name", input: null, opts: { headers: "Bad Name: x" }, error: "Name: value" },
  ],
});
