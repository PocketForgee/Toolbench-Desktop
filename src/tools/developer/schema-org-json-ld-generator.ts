import { ToolError, type ToolDef } from "../../core/types";
import { parseUrl } from "../_lib/url";

type Kind =
  | "Organization"
  | "LocalBusiness"
  | "Person"
  | "WebSite"
  | "Article"
  | "Product"
  | "Event"
  | "FAQPage"
  | "BreadcrumbList";
type Opt = {
  type: Kind;
  name: string;
  url: string;
  image: string;
  description: string;
  date: string;
  author: string;
  price: string;
  currency: string;
  address: string;
  phone: string;
  sameAs: string;
  search: string;
  items: string;
};

const KINDS: [Kind, string][] = [
  ["Organization", "Organization"],
  ["LocalBusiness", "Local business"],
  ["Person", "Person"],
  ["WebSite", "Website (search box)"],
  ["Article", "Article / blog post"],
  ["Product", "Product"],
  ["Event", "Event"],
  ["FAQPage", "FAQ"],
  ["BreadcrumbList", "Breadcrumbs"],
];
const is =
  (...k: Kind[]) =>
  (o: Record<string, unknown>) =>
    k.includes(o.type as Kind);
const DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})?)?$/;

const def: ToolDef<null, string, Opt> = {
  id: "schema-org-json-ld-generator",
  name: "Schema.org JSON-LD Generator",
  category: "Developer",
  template: "generator",
  keywords: ["json-ld", "schema markup", "structured data", "rich results", "faq schema", "breadcrumb schema"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Structured data for search rich results: organization, local business, article, product, event, FAQ and breadcrumbs, as a JSON-LD script tag to paste into the page.",
  options: {
    defaults: {
      type: "FAQPage",
      name: "",
      url: "",
      image: "",
      description: "",
      date: "",
      author: "",
      price: "",
      currency: "USD",
      address: "",
      phone: "",
      sameAs: "",
      search: "",
      items: "Does it work offline? | Yes, every tool runs on your device.\nIs it free? | Yes.",
    },
    fields: [
      { key: "type", label: "Type", type: "select", choices: KINDS },
      { key: "name", label: "Name or headline", type: "text", when: (o) => !is("FAQPage", "BreadcrumbList")(o) },
      { key: "url", label: "URL", type: "text", when: (o) => !is("FAQPage", "BreadcrumbList")(o) },
      {
        key: "image",
        label: "Image or logo URL",
        type: "text",
        when: is("Organization", "LocalBusiness", "Person", "Article", "Product", "Event"),
      },
      {
        key: "description",
        label: "Description",
        type: "text",
        when: is("Organization", "LocalBusiness", "Article", "Product", "Event"),
      },
      {
        key: "date",
        label: "Date",
        type: "text",
        placeholder: "2026-12-01 or 2026-12-01T19:30+05:30",
        when: is("Article", "Event"),
      },
      { key: "author", label: "Author", type: "text", when: is("Article") },
      { key: "price", label: "Price", type: "text", placeholder: "19.99", when: is("Product") },
      { key: "currency", label: "Currency", type: "text", placeholder: "USD, INR, EUR", when: is("Product") },
      { key: "address", label: "Address or venue", type: "text", when: is("LocalBusiness", "Event") },
      { key: "phone", label: "Phone", type: "text", when: is("LocalBusiness") },
      {
        key: "sameAs",
        label: "Profiles (one link per line)",
        type: "text",
        multiline: true,
        when: is("Organization", "LocalBusiness", "Person"),
      },
      {
        key: "search",
        label: "Search page URL",
        type: "text",
        placeholder: "https://example.com/search?q=",
        when: is("WebSite"),
      },
      {
        key: "items",
        label: "Lines",
        type: "text",
        multiline: true,
        hint: "FAQ: Question | Answer. Breadcrumbs: Name | URL",
        when: is("FAQPage", "BreadcrumbList"),
      },
    ],
  },
  async run(_, o) {
    const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
    const type = KINDS.some(([k]) => k === o.type) ? o.type : "Organization";
    const link = (v: string, what: string) => {
      const u = parseUrl(v);
      if (!/^https?:$/.test(u.protocol)) throw new ToolError(`The ${what} must be a web link.`);
      return u.href;
    };
    const opt = (v: string, what: string) => (v ? link(v, what) : undefined);
    const lines = str(o.items)
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const at = l.indexOf("|");
        return at < 0 ? [l, ""] : [l.slice(0, at).trim(), l.slice(at + 1).trim()];
      });
    const date = str(o.date);
    if (date && !DATE.test(date)) throw new ToolError("Write the date as 2026-12-01, or 2026-12-01T19:30+05:30.");
    const need = (v: string, msg: string) => {
      if (!v) throw new ToolError(msg);
      return v;
    };
    const base: Record<string, unknown> = { "@context": "https://schema.org", "@type": type };
    let data: Record<string, unknown>;
    if (type === "FAQPage") {
      if (!lines.length) throw new ToolError("Add questions as Question | Answer, one per line.");
      data = {
        ...base,
        mainEntity: lines.map(([q, a], i) => ({
          "@type": "Question",
          name: q,
          acceptedAnswer: { "@type": "Answer", text: need(a!, `Question ${i + 1} has no answer after |.`) },
        })),
      };
    } else if (type === "BreadcrumbList") {
      if (!lines.length) throw new ToolError("Add the trail as Name | URL, one per line, home first.");
      data = {
        ...base,
        itemListElement: lines.map(([n, u], i) => {
          // The current page, last in the trail, may leave its URL out.
          if (!u && i < lines.length - 1) throw new ToolError(`Step ${i + 1} needs a URL after |.`);
          return { "@type": "ListItem", position: i + 1, name: n, ...(u ? { item: link(u, "breadcrumb link") } : {}) };
        }),
      };
    } else {
      const name = need(str(o.name), "Enter the name.");
      const url = opt(str(o.url), "URL");
      const image = opt(str(o.image), "image link");
      const desc = str(o.description) || undefined;
      const sameAs = str(o.sameAs)
        .split(/\s+/)
        .filter(Boolean)
        .map((s) => link(s, "profile link"));
      const extra: Record<string, unknown> =
        type === "Article"
          ? {
              headline: name,
              datePublished: need(date, "Add the publish date."),
              ...(str(o.author) ? { author: { "@type": "Person", name: str(o.author) } } : {}),
            }
          : type === "Product"
            ? (() => {
                const price = str(o.price).replace(/,/g, "");
                if (price && !/^\d+(\.\d+)?$/.test(price))
                  throw new ToolError("Write the price as a number, like 19.99.");
                const cur = str(o.currency).toUpperCase() || "USD";
                if (!/^[A-Z]{3}$/.test(cur)) throw new ToolError("Use a 3-letter currency code, like USD or INR.");
                return price
                  ? {
                      offers: {
                        "@type": "Offer",
                        price,
                        priceCurrency: cur,
                        availability: "https://schema.org/InStock",
                      },
                    }
                  : {};
              })()
            : type === "Event"
              ? {
                  startDate: need(date, "Add the start date."),
                  location: { "@type": "Place", address: need(str(o.address), "Add the venue or address.") },
                }
              : type === "LocalBusiness"
                ? {
                    ...(str(o.address) ? { address: str(o.address) } : {}),
                    ...(str(o.phone) ? { telephone: str(o.phone) } : {}),
                  }
                : type === "WebSite" && str(o.search)
                  ? {
                      potentialAction: {
                        "@type": "SearchAction",
                        target: `${link(str(o.search), "search page")}{search_term_string}`,
                        "query-input": "required name=search_term_string",
                      },
                    }
                  : {};
      data = {
        ...base,
        ...(type === "Article" ? {} : { name }),
        ...(url ? { url } : {}),
        ...(image ? { [type === "Organization" ? "logo" : "image"]: image } : {}),
        ...(desc && type !== "Person" && type !== "WebSite" ? { description: desc } : {}),
        ...extra,
        ...(sameAs.length && is("Organization", "LocalBusiness", "Person")({ type }) ? { sameAs } : {}),
      };
    }
    // "<" as \u003c keeps a "</script>" inside a value from closing the tag.
    const json = JSON.stringify(data, null, 2).replace(/</g, "\\u003c");
    return `<script type="application/ld+json">\n${json}\n</script>`;
  },
  examples: [
    {
      name: "an FAQ",
      input: null,
      expect: (s) =>
        s.startsWith(
          '<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "FAQPage"',
        ) &&
        s.includes('"name": "Is it free?"') &&
        s.includes('"text": "Yes."'),
    },
    {
      name: "edge: a product, and </script> in a value is defused",
      input: null,
      opts: { type: "Product", name: "Pen </script>", price: "1,299.50", currency: "inr", url: "shop.in/pen" },
      expect: (s) =>
        s.includes('"name": "Pen \\u003c/script>"') &&
        s.includes('"price": "1299.50"') &&
        s.includes('"priceCurrency": "INR"') &&
        s.includes('"url": "https://shop.in/pen"') &&
        s.split("</script>").length === 2,
    },
    {
      name: "edge: breadcrumbs, last step without a link",
      input: null,
      opts: { type: "BreadcrumbList", items: "Home | example.com\nBlog | example.com/blog\nThis post" },
      expect: (s) =>
        s.includes('"position": 3,\n      "name": "This post"\n    }') &&
        s.includes('"item": "https://example.com/blog"'),
    },
    {
      name: "invalid: an event with no date",
      input: null,
      opts: { type: "Event", name: "Gig", address: "Pune" },
      error: "start date",
    },
  ],
};
export default def;
