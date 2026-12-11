import { caseTool } from "../_lib/case";

export default caseTool({
  id: "snake-case",
  name: "snake_case",
  to: "snake",
  keywords: ["snake case", "snake_case", "underscore", "python naming", "database column"],
  about: "Words or other cases to snake_case, for Python names and database columns.",
  examples: [
    { name: "from camelCase", input: "userAccountId", expect: "user_account_id" },
    {
      name: "edge: acronyms and spaces",
      input: "parseHTMLString\nFirst Name",
      expect: "parse_html_string\nfirst_name",
    },
    { name: "edge: punctuation dropped", input: "rate (%) / year", expect: "rate_year" },
  ],
});
