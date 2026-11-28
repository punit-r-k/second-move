"use client";
import dynamic from "next/dynamic";
import { Chess } from "chess.js";
import { sanLine } from "@/lib/chess";
import {
  CONCEPTS,
  type Analysis,
  type Color,
  type Evidence,
  type GameInput,
} from "@/lib/types";
import { findingExplanation, gameDate, type Pattern } from "@/lib/learning";
import { phaseReport } from "@/lib/report";
const Board = dynamic(() => import("./Board"), {
  ssr: false,
  loading: () => <div className="board-placeholder">Loading position…</div>,
});
interface Props {
  groups: Pattern[];
  selected: Evidence;
  game?: GameInput;
  games: Map<string, GameInput>;
  fen: string;
  orientation: Color;
  review: "played" | "best";
  step: number;
  line: string[];
  lastMove?: string;
  onSelect: (f: Evidence) => void;
  onReview: (line: "played" | "best") => void;
  onStep: (step: number) => void;
  onPractice: () => void;
}
export default function AnalysisDesk(p: Props) {
  const f = p.selected;
  const turn = new Chess(p.fen).turn();
  const explanation = findingExplanation(f);
  return (
    <div className="analysis-layout">
      <aside className="findings-panel">
        <h2>Choose a pattern</h2>
        <p className="small">
          Start with a repeated pattern, then choose a position to review.
        </p>
        {p.groups.map((g) => {
          const active = f.concept === g.concept;
          const example = (e: Evidence) => {
            const game = p.games.get(e.gameId);
            const opponent = game?.player === "b" ? game.white : game?.black;
            return (
              <button
                key={e.id}
                aria-pressed={e.id === f.id}
                onClick={() => p.onSelect(e)}
              >
                <strong>
                  Move {Math.ceil(e.ply / 2)} vs {opponent ?? "opponent"}
                </strong>
                <span>
                  {gameDate(game)} · {game?.player === "b" ? "Black" : "White"}
                </span>
              </button>
            );
          };
          return (
            <section
              key={g.concept}
              className={"finding-group " + (active ? "selected-group" : "")}
            >
              <button
                className="group-title"
                aria-expanded={active}
                onClick={() => p.onSelect(g.examples[0])}
              >
                <span className="kind">{g.kind}</span>
                <strong>{g.title}</strong>
                <span>
                  {g.games} {g.games === 1 ? "game" : "games"} ·{" "}
                  {g.examples.length}{" "}
                  {g.examples.length === 1 ? "position" : "positions"}
                </span>
                <span className={g.recurring ? "recurrence" : "small"}>
                  {g.recurring
                    ? "Repeated pattern"
                    : g.games === 1
                      ? "One-game example"
                      : "Needs individual review"}
                </span>
              </button>
              {active && (
                <div className="example-list">
                  {g.examples.slice(0, 5).map(example)}
                  {g.examples.length > 5 && (
                    <details>
                      <summary>
                        Show {g.examples.length - 5} more positions
                      </summary>
                      {g.examples.slice(5).map(example)}
                    </details>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </aside>
      <section className="board-panel" aria-labelledby="decision-heading">
        <div className="board-heading">
          <div>
            <h2 id="decision-heading" tabIndex={-1}>
              {p.step === 0
                ? "Before your move"
                : `${turn === "w" ? "White" : "Black"} to move`}
            </h2>
            <span>
              You played {p.game?.player === "b" ? "Black" : "White"} · Move{" "}
              {Math.ceil(f.ply / 2)}
            </span>
          </div>
          <span className="board-turn">
            {turn === "w" ? "White" : "Black"} to move
          </span>
        </div>
        <Board fen={p.fen} orientation={p.orientation} lastMove={p.lastMove} />
        <div className="line-tabs" aria-label="Choose a continuation">
          <button
            aria-pressed={p.review === "played"}
            onClick={() => p.onReview("played")}
          >
            <span>Your move</span>
            <strong>{f.playedSan}</strong>
          </button>
          <button
            aria-pressed={p.review === "best"}
            onClick={() => p.onReview("best")}
          >
            <span>Better choice</span>
            <strong>{f.bestSan}</strong>
          </button>
        </div>
        <p className="board-instruction">
          Choose a line above, then use <strong>Next move</strong> to follow the
          reply.
        </p>
        <div className="board-controls">
          <button onClick={() => p.onStep(0)} disabled={p.step === 0}>
            Reset
          </button>
          <button
            onClick={() => p.onStep(Math.max(0, p.step - 1))}
            disabled={p.step === 0}
          >
            Previous
          </button>
          <span>
            {p.step} / {p.line.length}
          </span>
          <button
            className="next-move"
            onClick={() => p.onStep(Math.min(p.line.length, p.step + 1))}
            disabled={p.step >= p.line.length}
          >
            Next move
          </button>
        </div>
        <div className="move-line" aria-label="Continuation moves">
          {sanLine(f.fen, p.line).map((san, i) => (
            <button
              key={i}
              aria-label={`Show position after ${san}, step ${i + 1}`}
              aria-pressed={p.step === i + 1}
              onClick={() => p.onStep(i + 1)}
            >
              {san}
            </button>
          ))}
        </div>
        {p.step === p.line.length && p.line.length > 0 && (
          <p className="line-finished">
            That’s the saved continuation. Compare the other line or try this
            position yourself.
          </p>
        )}
      </section>
      <aside className="evidence-panel">
        <span className="section-label">What to notice</span>
        <h2>{CONCEPTS[f.concept].title}</h2>
        <p className="game-label">
          {p.game?.white} vs {p.game?.black}
        </p>
        <p className="small">{gameDate(p.game)}</p>
        <p className="evidence-explanation">{explanation}</p>
        {f.concept !== "unclassified" && (
          <div className="habit">
            <strong>In your next game</strong>
            <p>{CONCEPTS[f.concept].hint}</p>
          </div>
        )}
        {f.concept !== "unclassified" ? (
          <button className="primary full" onClick={p.onPractice}>
            Try this position
          </button>
        ) : (
          <p className="small">
            Review both lines here. Practice is available for positions with a
            supported pattern.
          </p>
        )}
        <details className="engine-details">
          <summary>Why this position was selected</summary>
          <p>
            Two engine checks preferred {f.bestSan}. Their measured differences
            were {f.losses.map((n) => (n / 100).toFixed(2)).join(" and ")}{" "}
            evaluation points. Larger gaps mean a stronger engine preference;
            this is not your rating or win chance.
          </p>
          <p>
            Search depths: {f.depths.join(", ")}.{" "}
            {f.nodes ? "Nodes: " + f.nodes.join(", ") + "." : ""}
          </p>
          <p>{f.explanation}</p>
        </details>
      </aside>
    </div>
  );
}
export function PhaseOverview({
  analyses,
  findings,
  onSelect,
}: {
  analyses: Analysis[];
  findings: Evidence[];
  onSelect: (f: Evidence) => void;
}) {
  const statistics = phaseReport(analyses);
  return (
    <section className="phase-section">
      <h2>Where to look in the game</h2>
      <p>
        Use these examples to choose what to review next. Counts describe this
        set of games, not your ability rating.
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Game phase</th>
              <th>Decisions checked</th>
              <th>Review positions</th>
              <th>Next action</th>
            </tr>
          </thead>
          <tbody>
            {(["opening", "middlegame", "endgame"] as const).map((phase) => {
              const examples = findings.filter((f) => f.phase === phase);
              const checked = analyses.reduce(
                (n, a) => n + a.phases[phase].finiteComparisons,
                0,
              );
              return (
                <tr key={phase}>
                  <th>
                    {phase === "opening"
                      ? "Opening"
                      : phase === "middlegame"
                        ? "Middlegame"
                        : "Endgame"}
                  </th>
                  <td>{checked}</td>
                  <td>{examples.length}</td>
                  <td>
                    {examples[0] ? (
                      <button onClick={() => onSelect(examples[0])}>
                        View an example
                      </button>
                    ) : (
                      <span className="small">No confirmed examples</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <details>
        <summary>What these checks cover</summary>
        <p>
          {analyses.reduce((n, a) => n + a.screened, 0)} decisions screened.{" "}
          {analyses.reduce((n, a) => n + a.checked, 0)} candidates checked more
          deeply. {analyses.reduce((n, a) => n + a.unstable, 0)} withheld after
          verification. Short searches and narrow pattern checks can miss
          mistakes.
        </p>
        <p>
          The opening is the first 10 moves unless little material remains. The
          endgame starts when no more than 13 points of non-pawn material remain
          across both sides. Everything else is middlegame.
        </p>
        <div className="table-scroll">
          <table>
            <caption>Detailed quick-engine statistics</caption>
            <thead>
              <tr>
                <th>Phase</th>
                <th>Finite comparisons</th>
                <th>Average engine gap</th>
                <th>Gaps of at least 1.00</th>
              </tr>
            </thead>
            <tbody>
              {statistics.map((s) => (
                <tr key={s.phase}>
                  <th>
                    {s.phase === "opening"
                      ? "Opening"
                      : s.phase === "middlegame"
                        ? "Middlegame"
                        : "Endgame"}
                  </th>
                  <td>{s.finiteComparisons}</td>
                  <td>
                    {s.mean === null ? "No data" : (s.mean / 100).toFixed(2)}
                  </td>
                  <td>{s.screeningLargeLosses}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          These quick-search evaluation units are used to choose review
          positions. They do not measure your skill or win probability. Mate,
          bounded, and incomplete comparisons are omitted.
        </p>
      </details>
    </section>
  );
}
