import { codeTool } from "../_lib/jsontypes";

export default codeTool({
  id: "json-to-java-pojo",
  name: "JSON to Java POJO",
  lang: "java",
  keywords: ["json", "java", "pojo", "class", "jackson", "getters setters", "generate"],
  about: "Java classes with getters, setters and Jackson names from a JSON sample.",
  sample: [
    "public class Root {",
    '    @JsonProperty("user_name")',
    "    private String userName;",
    "    public static class Order {",
    "    public List<Order> getOrders() { return orders; }",
  ],
});
