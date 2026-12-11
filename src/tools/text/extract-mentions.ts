import { extractTool } from "../_lib/extract";

// @handle not preceded by a word character, so emails (ana@example.com) don't count.
const MENTION = /(?<![\p{L}\p{N}_.])@([\p{L}\p{N}_](?:[\p{L}\p{N}_.]*[\p{L}\p{N}_])?)/gu;

export default extractTool({
  id: "extract-mentions",
  name: "Extract Mentions",
  keywords: ["extract mentions", "find usernames", "at mentions", "handles", "tagged users"],
  about: "Every @username in a post, thread or chat export. Email addresses are left out.",
  find: (text) => Array.from(text.matchAll(MENTION), (m) => "@" + m[1]!),
  key: (s) => s.toLowerCase(),
  examples: [
    { name: "mentions", input: "Thanks @ana_k and @Bo.Lee! cc @ana_k", expect: "@ana_k\n@Bo.Lee" },
    { name: "edge: emails skipped, trailing dot dropped", input: "mail ana@example.com, ping @dev.", expect: "@dev" },
    { name: "edge: lone @", input: "meet @ 5", expect: "" },
  ],
});
