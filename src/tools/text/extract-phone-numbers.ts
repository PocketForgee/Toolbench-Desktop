import { extractTool } from "../_lib/extract";

// A + or digit, then 7–15 digits in total with spaces, dots, dashes or brackets between (E.164 allows 15).
const PHONE = /(?<![\p{L}\p{N}])(?:\+|\(?\d)[\d\s().-]{5,22}\d(?![\p{L}\p{N}])/gu;

export default extractTool({
  id: "extract-phone-numbers",
  name: "Extract Phone Numbers",
  keywords: ["extract phone numbers", "find phone numbers", "phone extractor", "contact numbers", "mobile numbers"],
  about:
    "Phone numbers in any common format (+91 98765 43210, (555) 010-0199, 020 7946 0958), one per line as written.",
  find: (text) =>
    Array.from(text.matchAll(PHONE), (m) => m[0].trim()).filter((p) => {
      const d = p.replace(/\D/g, "").length;
      // Dates (2026-12-12) and plain years aren't phone numbers.
      return (
        d >= 7 && d <= 15 && !/^\d{4}[-./]\d{1,2}[-./]\d{1,2}$/.test(p) && !/^\d{1,2}[-./]\d{1,2}[-./]\d{2,4}$/.test(p)
      );
    }),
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
