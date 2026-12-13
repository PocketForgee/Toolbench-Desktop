import { codeTool } from "../_lib/jsontypes";

export default codeTool({
  id: "json-to-typescript",
  name: "JSON to TypeScript",
  category: "Data",
  lang: "typescript",
  keywords: [
    "json to typescript",
    "json to ts interface",
    "typescript types from json",
    "generate interface",
    "infer types",
  ],
  about:
    "TypeScript interfaces from a JSON sample. Lists of objects merge into one type: keys missing from some items become optional, and null makes a field nullable.",
  sample: ["export interface Root {", "  user_name: string;", "  orders: Order[];", "  qty?: number;", "  zip: null;"],
});
