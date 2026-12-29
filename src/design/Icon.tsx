import { PC } from "../ui/motion";
import { ICON, type IconName } from "./icons";
import { pcSvg } from "./pcIcons";

/** Decorative icon (aria-hidden); the control around it carries the label. */
export function Icon({ name, size = 16 }: { name: IconName; size?: 14 | 16 | 18 | 20 | 22 | 24 | 26 | 30 | 36 | 52 }) {
  return (
    <svg
      className={PC ? "i" : undefined}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={PC ? 1.75 : 1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: PC ? pcSvg(name) : ICON[name] }}
    />
  );
}
