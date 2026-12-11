import { codeTool } from "../_lib/jsontypes";

export default codeTool({
  id: "json-to-rust-serde",
  name: "JSON to Rust (Serde)",
  lang: "rust",
  keywords: ["json", "rust", "serde", "struct", "derive", "types", "generate"],
  about: "Rust structs with Serde derives from a JSON sample. Missing or null keys become Option.",
  sample: [
    "pub struct Root {",
    "    pub user_name: String,",
    "    pub zip: Value,",
    "    pub qty: Option<i64>,",
    "    pub orders: Vec<Order>,",
  ],
});
