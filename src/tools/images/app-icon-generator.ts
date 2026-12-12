import { imageTool } from "../_lib/imagetool";

type Opt = { android: boolean; ios: boolean; web: boolean };

const ANDROID: [string, number][] = (
  [
    ["mdpi", 48],
    ["hdpi", 72],
    ["xhdpi", 96],
    ["xxhdpi", 144],
    ["xxxhdpi", 192],
  ] as const
).flatMap(([d, s]) => [
  [`android/mipmap-${d}/ic_launcher.png`, s] as [string, number],
  [`android/mipmap-${d}/ic_launcher_round.png`, s] as [string, number],
]);
const IOS: [string, number][] = [1024, 180, 167, 152, 120, 87, 80, 76, 60, 58, 40, 29, 20].map((s) => [
  `ios/AppIcon-${s}.png`,
  s,
]);

export default imageTool<Opt>({
  id: "app-icon-generator",
  name: "App Icon Generator",
  keywords: ["app icon generator", "android launcher icons", "ios app icon sizes", "play store icon 512"],
  about:
    "Make app icons at every size from one square picture: Android launcher icons for each screen density (square and round), the 512 px Play Store icon, iOS icons from 20 to 1024 px, and web icons, in one ZIP with folders. Start from 1024 × 1024 with no transparency for iOS.",
  suffix: "",
  file: { many: true, hint: "One square picture, 1024 px or larger.", noun: ["picture", "pictures"] },
  options: {
    defaults: { android: true, ios: true, web: false },
    fields: [
      { key: "android", label: "Android (with Play Store 512)", type: "toggle" },
      { key: "ios", label: "iPhone and iPad", type: "toggle" },
      { key: "web", label: "Web (192 and 512)", type: "toggle" },
    ],
  },
  job: {
    tool: "image-icons",
    opts: (o) => ({
      set: [
        ...(o.android ? [...ANDROID, ["playstore-512.png", 512]] : []),
        ...(o.ios ? IOS : []),
        ...(o.web
          ? [
              ["web/icon-192.png", 192],
              ["web/icon-512.png", 512],
            ]
          : []),
      ],
      name: "app-icons",
    }),
  },
  checks: [
    "each icon comes out square at its size (engine test split_and_icons)",
    "edge: files named _round are cut to a circle (engine)",
    "invalid: a file that isn't a picture is refused (engine test)",
  ],
});
