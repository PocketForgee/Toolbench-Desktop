import { codeTool } from "../_lib/jsontypes";

export default codeTool({
  id: "json-to-python-pydantic",
  name: "JSON to Python (Pydantic)",
  lang: "pydantic",
  keywords: ["json", "python", "pydantic", "basemodel", "dataclass", "types", "generate"],
  about: "Pydantic models from a JSON sample, with Optional fields where keys are missing or null.",
  sample: [
    "class Root(BaseModel):",
    "    user_name: str",
    "    zip: Any = None",
    "    qty: Optional[int] = None",
    "    orders: list[Order]",
  ],
});
