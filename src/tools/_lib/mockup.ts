// Screenshot mockups: the engine draws the frame (crates/engine/src/frame.rs); the app draws the address or title.
import type { OptionField } from "../../core/types";
import { hex6, imageTool } from "./imagetool";
import { drawText } from "./textstamp";

export type MockOpt = { label: string; dark: boolean; bg: string; clear: boolean; pad: number; shadow: boolean };

interface Meta {
  id: string;
  name: string;
  kind: "browser" | "mac" | "windows" | "phone" | "laptop";
  keywords: string[];
  about: string;
  /** What the label field means, if the frame has one. */
  label?: [field: string, example: string];
  /** The toggle's words for the dark version. */
  dark?: string;
}

export function mockupTool(m: Meta) {
  const fields: OptionField[] = [
    ...(m.label ? [{ key: "label", label: m.label[0], type: "text", placeholder: m.label[1] } as OptionField] : []),
    { key: "dark", label: m.dark ?? "Dark", type: "toggle" },
    { key: "clear", label: "Transparent background", type: "toggle" },
    { key: "bg", label: "Background", type: "color", when: (o) => !o.clear },
    { key: "pad", label: "Room around it", type: "slider", min: 0, max: 25 },
    { key: "shadow", label: "Shadow", type: "toggle" },
  ];
  return imageTool<MockOpt>({
    id: m.id,
    name: m.name,
    keywords: m.keywords,
    about: m.about,
    suffix: `-${m.kind}`,
    options: {
      defaults: { label: m.label?.[1] ?? "", dark: false, bg: "#f7f2e8", clear: false, pad: 8, shadow: true },
      fields,
    },
    async ops(o) {
      const dark = Boolean(o.dark);
      const text = String(o.label ?? "").trim();
      const label = text
        ? (await drawText({ text, size: 3, color: dark ? "#cdcbd6" : "#46444f", weight: 500, wrap: 5 })).png
        : "";
      return [
        {
          op: "frame",
          kind: m.kind,
          dark,
          bg: o.clear ? "none" : hex6(o.bg),
          pad: Number(o.pad) || 0,
          shadow: Boolean(o.shadow),
          label,
        },
      ];
    },
    encode: () => ({ format: "png" }),
    checks: [
      "the screenshot shows through inside the frame (engine test every_frame_holds_the_screenshot_inside_it)",
      "edge: a transparent background stays transparent in the PNG (engine test)",
      "invalid: a file that isn't a picture is skipped with a clear message (engine test)",
    ],
  });
}
