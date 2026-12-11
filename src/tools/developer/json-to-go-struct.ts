import { codeTool } from "../_lib/jsontypes";

export default codeTool({
  id: "json-to-go-struct",
  name: "JSON to Go Struct",
  lang: "go",
  keywords: ["json", "go", "golang", "struct", "types", "json tags", "generate"],
  about: "Go structs with json tags from a JSON sample. Missing keys get omitempty, nulls a pointer.",
  sample: [
    "type Root struct {",
    '\tID int64 `json:"id"`',
    '\tUserName string `json:"user_name"`',
    "\tZip any",
    '\tQty int64 `json:"qty,omitempty"`',
    '\tOrders []Order `json:"orders"`',
  ],
});
