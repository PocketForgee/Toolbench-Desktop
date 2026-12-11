import { caseTool } from "../_lib/case";

export default caseTool({
  id: "path-case",
  name: "path/case",
  to: "path",
  keywords: ["path case", "path/case", "folder path", "route", "slash case"],
  about: "Words or other cases to path/case, for folders and routes.",
  examples: [
    { name: "from PascalCase", input: "UserSettingsPage", expect: "user/settings/page" },
    { name: "edge: dots and dashes", input: "app.core-utils", expect: "app/core/utils" },
    { name: "edge: two lines", input: "a b\nc_d", expect: "a/b\nc/d" },
  ],
});
