import { caseTool } from "../_lib/case";

export default caseTool({
  id: "kebab-case",
  name: "kebab-case",
  to: "kebab",
  keywords: ["kebab case", "kebab-case", "css class", "url", "dash case"],
  about: "Words or other cases to kebab-case, for CSS classes, file names and URLs.",
  examples: [
    { name: "from PascalCase", input: "PrimaryButtonLarge", expect: "primary-button-large" },
    { name: "edge: snake and spaces", input: "nav_bar\nMain Menu Item", expect: "nav-bar\nmain-menu-item" },
    { name: "edge: digits", input: "h1 Title2", expect: "h1-title2" },
  ],
});
