// Person or AI: who does a step or decides a decision, as two large cards
// (Paper: "Workmap · decision window", board ④).
import type { ReactNode } from "react";
import { Bot, Check, User } from "lucide-react";
import "./prompt-windows.css";

/** Person or AI, as two large cards. */
export function WhoCards({
  question,
  value,
  onChange,
  person = "Someone does it",
  ai = "An agent, skill or AI app does it",
}: {
  question: string;
  value: "human" | "ai" | null;
  onChange: (next: "human" | "ai") => void;
  person?: string;
  ai?: string;
}) {
  const card = (
    kind: "human" | "ai",
    label: string,
    hint: string,
    icon: ReactNode,
  ) => (
    <button
      type="button"
      role="radio"
      aria-checked={value === kind}
      className="who-card"
      data-kind={kind}
      onClick={() => onChange(kind)}
    >
      <span className="who-card-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="who-card-text">
        <strong>{label}</strong>
        <small>{hint}</small>
      </span>
      {value === kind && (
        <span className="who-card-tick" aria-hidden="true">
          <Check />
        </span>
      )}
    </button>
  );
  return (
    <div className="who-cards-field">
      <h3>{question}</h3>
      <div className="who-cards" role="radiogroup" aria-label={question}>
        {card("human", "Person", person, <User />)}
        {card("ai", "AI", ai, <Bot />)}
      </div>
    </div>
  );
}

