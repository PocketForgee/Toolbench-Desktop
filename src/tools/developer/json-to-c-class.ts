import { codeTool } from "../_lib/jsontypes";

export default codeTool({
  id: "json-to-c-class",
  name: "JSON to C# Class",
  lang: "csharp",
  keywords: ["json", "c#", "csharp", "dotnet", "class", "system.text.json", "generate"],
  about: "C# classes for System.Text.Json from a JSON sample.",
  sample: [
    "public class Root",
    '    [JsonPropertyName("user_name")]',
    "    public string UserName { get; set; }",
    "    public long? Qty { get; set; }",
    "    public List<Order> Orders { get; set; }",
  ],
});
