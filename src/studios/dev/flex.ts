// Flexbox Playground: the container and item settings, and the CSS they make.

export type FlexBox = {
  direction: "row" | "row-reverse" | "column" | "column-reverse";
  wrap: "nowrap" | "wrap" | "wrap-reverse";
  justify: "flex-start" | "center" | "flex-end" | "space-between" | "space-around" | "space-evenly";
  align: "stretch" | "flex-start" | "center" | "flex-end" | "baseline";
  content: "normal" | "flex-start" | "center" | "flex-end" | "space-between" | "space-around" | "stretch";
  gap: number;
};
export type FlexItem = { grow: number; shrink: number; basis: string; order: number; self: "auto" | FlexBox["align"] };

export const BOX: FlexBox = {
  direction: "row",
  wrap: "nowrap",
  justify: "flex-start",
  align: "stretch",
  content: "normal",
  gap: 8,
};
export const ITEM: FlexItem = { grow: 0, shrink: 1, basis: "auto", order: 0, self: "auto" };

/** A flex-basis value CSS accepts: auto, content, 0, or a number with px, %, em, rem, vw or vh. */
export const okBasis = (s: string) => /^(auto|content|0|\d+(\.\d+)?(px|%|em|rem|vw|vh))$/.test(s.trim());

/** CSS for the container and for each item that differs from the defaults. */
export function flexCss(box: FlexBox, items: FlexItem[]) {
  const c = [
    "display: flex",
    box.direction !== BOX.direction && `flex-direction: ${box.direction}`,
    box.wrap !== BOX.wrap && `flex-wrap: ${box.wrap}`,
    box.justify !== BOX.justify && `justify-content: ${box.justify}`,
    box.align !== BOX.align && `align-items: ${box.align}`,
    box.content !== BOX.content && `align-content: ${box.content}`,
    box.gap && `gap: ${box.gap}px`,
  ].filter(Boolean);
  const out = [`.container {\n${c.map((l) => `  ${l};`).join("\n")}\n}`];
  items.forEach((it, i) => {
    const l = [
      (it.grow !== ITEM.grow || it.shrink !== ITEM.shrink || it.basis !== ITEM.basis) &&
        `flex: ${it.grow} ${it.shrink} ${okBasis(it.basis) ? it.basis.trim() : "auto"}`,
      it.order !== ITEM.order && `order: ${it.order}`,
      it.self !== ITEM.self && `align-self: ${it.self}`,
    ].filter(Boolean);
    if (l.length) out.push(`.item:nth-child(${i + 1}) {\n${l.map((x) => `  ${x};`).join("\n")}\n}`);
  });
  return out.join("\n\n") + "\n";
}
