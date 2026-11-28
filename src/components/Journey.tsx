"use client";
import type { Stage } from "@/lib/learning";
import { MAX_GAME_LIMIT } from "@/lib/game-window";
import { STYLE_LABELS, type StyleFilter } from "@/lib/game-style";
export function StyleControl({
  value,
  onChange,
  disabled = false,
  id = "game-style",
}: {
  value: StyleFilter;
  onChange: (style: StyleFilter) => void;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <div className="style-control">
      <label htmlFor={id}>Game style</label>
      <select
        id={id}
        name="gameStyle"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as StyleFilter)}
      >
        {(Object.keys(STYLE_LABELS) as StyleFilter[]).map((style) => (
          <option key={style} value={style}>
            {STYLE_LABELS[style]}
          </option>
        ))}
      </select>
    </div>
  );
}
export function Journey({
  stage,
  hasGames,
  hasReport,
  onNavigate,
}: {
  stage: Stage;
  hasGames: boolean;
  hasReport: boolean;
  onNavigate: (stage: Stage) => void;
}) {
  const steps: { id: Stage; title: string; complete: boolean }[] = [
    { id: "import", title: "Add games", complete: hasGames },
    { id: "analysis", title: "Review", complete: hasReport },
    { id: "practice", title: "Practice", complete: false },
  ];
  return (
    <nav className="journey" aria-label="Your improvement steps">
      <ol>
        {steps.map((step, i) => (
          <li key={step.id}>
            <button
              aria-current={stage === step.id ? "step" : undefined}
              onClick={() => onNavigate(step.id)}
            >
              <span
                className={"step-number " + (step.complete ? "complete" : "")}
                aria-hidden="true"
              >
                {i + 1}
              </span>
              <span>{step.title}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
export function GameCount({
  value,
  disabled,
  onChange,
  onBlur,
}: {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  onBlur: () => void;
}) {
  return (
    <div className="game-count">
      <label htmlFor="game-limit">Recent games</label>
      <input
        id="game-limit"
        name="gameLimit"
        type="number"
        inputMode="numeric"
        min={1}
        max={MAX_GAME_LIMIT}
        step={1}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        aria-describedby="game-limit-help"
      />
      <span id="game-limit-help">Choose 1–{MAX_GAME_LIMIT} games.</span>
    </div>
  );
}
export function EmptyState({
  title,
  description,
  action,
  onAction,
  children,
}: {
  title: string;
  description: string;
  action: string;
  onAction: () => void;
  children?: React.ReactNode;
}) {
  return (
    <section className="empty-state">
      <h2>{title}</h2>
      <p>{description}</p>
      <button className="primary" onClick={onAction}>
        {action}
      </button>
      {children}
    </section>
  );
}
