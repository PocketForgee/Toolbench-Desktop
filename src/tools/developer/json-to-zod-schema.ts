import { codeTool } from "../_lib/jsontypes";

export default codeTool({
  id: "json-to-zod-schema",
  name: "JSON to Zod Schema",
  lang: "zod",
  keywords: ["json", "zod", "schema", "typescript", "validation", "infer", "generate"],
  about: "A Zod schema and its TypeScript type from a JSON sample.",
  sample: [
    "export const RootSchema = z.object({",
    "  user_name: z.string(),",
    "  qty: z.number().int().optional(),",
    "  orders: z.array(OrderSchema),",
    "export type Root = z.infer<typeof RootSchema>;",
  ],
});
