import { caseTool } from "../_lib/case";

export default caseTool({
  id: "pascalcase",
  name: "PascalCase",
  to: "pascal",
  keywords: ["pascalcase", "pascal case", "class name", "upper camel case", "identifier"],
  about: "Words or other cases to PascalCase, for class and type names.",
  examples: [
    { name: "phrase", input: "user profile card", expect: "UserProfileCard" },
    { name: "edge: from snake and camel", input: "order_line_item\nhtmlParser", expect: "OrderLineItem\nHtmlParser" },
    { name: "edge: empty lines stay", input: "a b\n\nc d", expect: "AB\n\nCD" },
  ],
});
