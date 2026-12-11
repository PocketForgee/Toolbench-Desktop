import { extractTool, phoneMatches } from "../_lib/extract";

export default extractTool({
  id: "extract-phone-numbers",
  name: "Extract Phone Numbers",
  keywords: ["extract phone numbers", "find phone numbers", "phone extractor", "contact numbers", "mobile numbers"],
  about:
    "Phone numbers in any common format (+91 98765 43210, (555) 010-0199, 020 7946 0958), one per line as written.",
  find: (text) => phoneMatches(text).map((m) => m.value),
  key: (s) => s.replace(/\D/g, ""),
  examples: [
    {
      name: "numbers in a signature",
      input: "Call +91 98765 43210 or (555) 010-0199. Office: 020 7946 0958.",
      expect: "+91 98765 43210\n(555) 010-0199\n020 7946 0958",
    },
    {
      name: "edge: dates and short numbers skipped",
      input: "On 2026-12-12 dial 112 or 555.010.0123",
      expect: "555.010.0123",
    },
    {
      name: "edge: same digits, different format, counted once",
      input: "+1 555 010 0199, +1-555-010-0199",
      expect: "+1 555 010 0199",
    },
  ],
});
