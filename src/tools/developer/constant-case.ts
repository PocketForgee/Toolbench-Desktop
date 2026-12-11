import { caseTool } from "../_lib/case";

export default caseTool({
  id: "constant-case",
  name: "CONSTANT_CASE",
  to: "constant",
  keywords: ["constant case", "screaming snake", "upper snake", "env variable", "macro"],
  about: "Words or other cases to CONSTANT_CASE, for constants and environment variables.",
  examples: [
    { name: "from camelCase", input: "maxRetryCount", expect: "MAX_RETRY_COUNT" },
    { name: "edge: kebab", input: "api-base-url", expect: "API_BASE_URL" },
    { name: "edge: German ß upper-cases to SS", input: "straße name", expect: "STRASSE_NAME" },
  ],
});
