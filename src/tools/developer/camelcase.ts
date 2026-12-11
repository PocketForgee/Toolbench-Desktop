import { caseTool } from "../_lib/case";

export default caseTool({
  id: "camelcase",
  name: "camelCase",
  to: "camel",
  keywords: ["camelcase", "camel case", "variable name", "identifier", "javascript naming"],
  about: "Words, snake_case or kebab-case names to camelCase, one per line.",
  examples: [
    { name: "phrase", input: "Hello world, again!", expect: "helloWorldAgain" },
    {
      name: "edge: other cases, line by line",
      input: "user_id\nXMLHttpRequest\nget-HTTP-status",
      expect: "userId\nxmlHttpRequest\ngetHttpStatus",
    },
    { name: "edge: digits and accents", input: "version 2 émigré", expect: "version2Émigré" },
  ],
});
