import { imageTool } from "../_lib/imagetool";

type Opt = { name: string; color: string };

export const FAVICON_SET: [string, number][] = [
  ["favicon-16x16.png", 16],
  ["favicon-32x32.png", 32],
  ["apple-touch-icon.png", 180],
  ["android-chrome-192x192.png", 192],
  ["android-chrome-512x512.png", 512],
];

export function manifest(name: string, color: string) {
  return JSON.stringify(
    {
      name,
      short_name: name.slice(0, 12),
      icons: [
        { src: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png" },
        { src: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png" },
      ],
      theme_color: color,
      background_color: color,
      display: "standalone",
    },
    null,
    2,
  );
}

export const HEAD = `<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">`;

export default imageTool<Opt>({
  id: "favicon-generator",
  name: "Favicon Generator",
  keywords: ["favicon generator", "website icon", "favicon ico from png", "apple touch icon"],
  about:
    "Make every favicon a website needs from one square picture: favicon.ico (16, 32 and 48 px inside), PNG icons, the Apple touch icon, Android icons and site.webmanifest, in one ZIP, plus the HTML to paste into your page's <head>. A non-square picture is cropped to its centre.",
  suffix: "",
  file: { many: true, hint: "One picture, ideally square and at least 512 px.", noun: ["picture", "pictures"] },
  options: {
    defaults: { name: "My site", color: "#ffffff" },
    fields: [
      { key: "name", label: "Site name (for the manifest)", type: "text" },
      { key: "color", label: "Theme colour", type: "color" },
    ],
  },
  job: {
    tool: "image-icons",
    opts: (o) => ({
      set: FAVICON_SET,
      ico: [16, 32, 48],
      extra: [
        ["site.webmanifest", manifest(o.name || "My site", o.color)],
        ["head.html", HEAD],
      ],
      name: "favicons",
      note: `Put the files in your site's root folder, then paste into <head>:\n\n${HEAD}`,
    }),
  },
  checks: [
    "icons come out at each size and favicon.ico holds 16, 32 and 48 (engine test split_and_icons)",
    "edge: a wide picture is cropped to its centre square (engine)",
    "invalid: a file that isn't a picture is refused (engine test)",
  ],
});
