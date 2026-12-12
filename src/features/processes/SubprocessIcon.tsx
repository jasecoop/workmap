import type { SVGProps } from "react";

// Anything inside a work map (a sub-process or a step): a line that branches
// off its parent into a box of its own.
export function SubprocessIcon({
  size = 16,
  ...props
}: SVGProps<SVGSVGElement> & { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M5 3v8a3 3 0 0 0 3 3h6" />
      <rect x="14" y="10" width="8" height="8" rx="2" />
    </svg>
  );
}
