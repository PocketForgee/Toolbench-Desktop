import type { ToolDef } from "../../core/types";
import { dropParams, eachUrl, isUtm } from "../_lib/url";

const def: ToolDef<string, string> = {
  id: "utm-cleaner",
  name: "UTM Cleaner",
  category: "Developer",
  template: "text",
  keywords: ["remove utm", "utm cleaner", "strip utm parameters", "clean campaign link", "utm_source"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Removes utm_source, utm_medium and the other utm_ tags from every link in the text. Other parameters stay as they were.",
  async run(text) {
    return eachUrl(text, (u) => {
      const { url, removed } = dropParams(u, isUtm);
      return removed.length ? url.href : null;
    });
  },
  examples: [
    {
      name: "a newsletter link",
      input: "Read it: https://blog.example.com/post?id=7&utm_source=news&utm_medium=email&UTM_campaign=may.",
      expect: "Read it: https://blog.example.com/post?id=7.",
    },
    { name: "edge: only utm tags", input: "https://x.io/?utm_source=a#top", expect: "https://x.io/#top" },
    {
      name: "edge: links without tags stay exactly",
      input: "see www.example.com/a?b=c%20d",
      expect: "see www.example.com/a?b=c%20d",
    },
  ],
};
export default def;
