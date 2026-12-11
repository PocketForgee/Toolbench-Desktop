import { ToolError, type ToolDef } from "../../core/types";
import { dropParams, isUtm, parseUrl } from "../_lib/url";

type Opt = {
  url: string;
  source: string;
  medium: string;
  campaign: string;
  term: string;
  content: string;
  lower: boolean;
};

const def: ToolDef<null, string, Opt> = {
  id: "utm-link-builder",
  name: "UTM Link Builder",
  category: "Developer",
  template: "generator",
  keywords: [
    "utm builder",
    "campaign url",
    "utm parameters",
    "google analytics link",
    "tracking link",
    "campaign tagging",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Adds utm_source, utm_medium and utm_campaign (plus term and content) to a link, so analytics shows where visits came from. Old utm tags on the link are replaced.",
  options: {
    defaults: {
      url: "https://example.com/spring",
      source: "newsletter",
      medium: "email",
      campaign: "spring_sale",
      term: "",
      content: "",
      lower: true,
    },
    fields: [
      { key: "url", label: "Link", type: "text" },
      { key: "source", label: "Source (where: newsletter, google)", type: "text" },
      { key: "medium", label: "Medium (how: email, cpc, social)", type: "text" },
      { key: "campaign", label: "Campaign", type: "text" },
      { key: "term", label: "Term (paid keywords, optional)", type: "text" },
      { key: "content", label: "Content (which link or ad, optional)", type: "text" },
      { key: "lower", label: "Lower case (analytics treats Email and email as two)", type: "toggle" },
    ],
  },
  async run(_, o) {
    const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
    if (!str(o.url)) throw new ToolError("Enter the link to tag.");
    const { url } = dropParams(parseUrl(str(o.url)), isUtm);
    const tags: [string, string][] = [
      ["utm_source", str(o.source)],
      ["utm_medium", str(o.medium)],
      ["utm_campaign", str(o.campaign)],
      ["utm_term", str(o.term)],
      ["utm_content", str(o.content)],
    ];
    if (!tags[0]![1]) throw new ToolError("Add a source: it's the one tag analytics needs.");
    for (const [k, v] of tags)
      if (v) url.searchParams.append(k, o.lower === false ? v : v.toLowerCase().replace(/\s+/g, "_"));
    return url.href;
  },
  examples: [
    {
      name: "a newsletter link",
      input: null,
      expect: "https://example.com/spring?utm_source=newsletter&utm_medium=email&utm_campaign=spring_sale",
    },
    {
      name: "edge: keeps other params and the fragment, replaces old tags",
      input: null,
      opts: {
        url: "shop.example.com/p?id=4&utm_source=old#buy",
        source: "Instagram",
        medium: "Social",
        campaign: "May Drop",
        content: "story 2",
      },
      expect:
        "https://shop.example.com/p?id=4&utm_source=instagram&utm_medium=social&utm_campaign=may_drop&utm_content=story_2#buy",
    },
    { name: "invalid: no source", input: null, opts: { source: " " }, error: "Add a source" },
  ],
};
export default def;
