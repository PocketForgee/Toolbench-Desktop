import { extractTool } from "../_lib/extract";

// A hashtag starts after a space or line start (not inside a URL like /page#top) and has a letter.
const TAG = /(?<=^|[^\p{L}\p{N}_&/#])#([\p{L}\p{M}\p{N}_]*\p{L}[\p{L}\p{M}\p{N}_]*)/gu;

export default extractTool({
  id: "extract-hashtags",
  name: "Extract Hashtags",
  keywords: ["extract hashtags", "find hashtags", "hashtag list", "instagram tags", "tag extractor"],
  about: "Every #hashtag in a post or caption, in any language. #1 and links like page#top are skipped.",
  find: (text) => Array.from(text.matchAll(TAG), (m) => "#" + m[1]!),
  key: (s) => s.toLocaleLowerCase(),
  examples: [
    {
      name: "tags in a caption",
      input: "Sunset 🌅 #travel #Goa #travel #nofilter",
      expect: "#travel\n#Goa\n#nofilter",
    },
    {
      name: "edge: numbers, links and other scripts",
      input: "#1 fan https://x.io/a#top #दिवाली #2024goals",
      expect: "#दिवाली\n#2024goals",
    },
    { name: "edge: sorted", input: "#b #a #C", opts: { sort: true }, expect: "#a\n#b\n#C" },
  ],
});
