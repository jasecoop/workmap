// The Workmap mark (three stages on a line) draws itself while the company
// loads: the line runs, then each stage settles in turn.
import "./magic.css";

export function BootMark({
  label,
  detail,
}: {
  label: string;
  detail?: string;
}) {
  return (
    <div role="status" aria-live="polite" className="magic-boot">
      <svg
        className="magic-boot-mark"
        viewBox="0 0 64 32"
        width="80"
        height="40"
        aria-hidden="true"
      >
        <path d="M8 16 H56" />
        <rect x="2" y="8" width="16" height="16" rx="3.5" />
        <rect x="24" y="8" width="16" height="16" rx="3.5" />
        <rect x="46" y="8" width="16" height="16" rx="3.5" />
      </svg>
      <span className="magic-boot-label">{label}</span>
      {detail && <span className="magic-boot-detail">{detail}</span>}
    </div>
  );
}
