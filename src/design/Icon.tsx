import { ICON, type IconName } from "./icons";

/** Decorative icon (aria-hidden); the control around it carries the label. */
export function Icon({ name, size = 16 }: { name: IconName; size?: 14 | 16 | 18 | 20 | 22 | 24 }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: ICON[name] }}
    />
  );
}
