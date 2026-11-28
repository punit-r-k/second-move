"use client";
import { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { Chess } from "chess.js";
import { play, uci } from "@/lib/chess";
import { CONCEPTS, type Attempt, type Color, type Evidence } from "@/lib/types";
import { findingExplanation } from "@/lib/learning";
import type { SaveStatus } from "@/lib/learning";
const Board = dynamic(() => import("./Board"), {
  ssr: false,
  loading: () => (
    <div className="board-placeholder">Loading your position…</div>
  ),
});
interface Props {
  finding: Evidence;
  orientation: Color;
  index: number;
  total: number;
  revealed: boolean;
  accepted: boolean;
  saveStatus: SaveStatus;
  styleName: string;
  move: string;
  grading: boolean;
  feedback: string;
  verdict: Attempt["verdict"] | null;
  promotion: string[];
  onMove: (move: string) => void;
  onDrag: (from: string, to: string) => void;
  onCheck: () => void;
  onReveal: () => void;
  onNext: () => void;
  onReview: () => void;
}
export default function PracticeView(p: Props) {
  const [typedMove, setTypedMove] = useState("");
  const [moveError, setMoveError] = useState("");
  const promotions = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (p.promotion.length)
      promotions.current?.querySelector("button")?.focus();
  }, [p.promotion.length]);
  const legal = new Chess(p.finding.fen).moves({ verbose: true });
  const selected = legal.find((m) => uci(m) === p.move);
  function applyTypedMove() {
    try {
      const board = new Chess(p.finding.fen);
      const input = typedMove.trim();
      const move = /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(input)
        ? play(board, input)
        : board.move(input);
      p.onMove(uci(move));
      setMoveError("");
    } catch {
      setMoveError(
        "That move is not legal here. Enter a legal move such as Nf3, or move a piece on the board.",
      );
    }
  }
  let fen = p.finding.fen;
  const shownMove = p.revealed ? p.move || p.finding.best : p.move;
  if (shownMove) {
    const preview = new Chess(fen);
    try {
      play(preview, shownMove);
      fen = preview.fen();
    } catch {
      /* Keep the valid source position. */
    }
  }
  return (
    <section className="practice-layout">
      <div className="practice-board">
        <div className="board-heading">
          <div>
            <h2 id="practice-position-heading">
              Position {p.index + 1} of {p.total}
            </h2>
            <span>
              {p.revealed
                ? "Compare what changed"
                : `${p.orientation === "w" ? "White" : "Black"} to move · You are ${p.orientation === "w" ? "White" : "Black"}`}
            </span>
            <span className="style-pill">{p.styleName}</span>
          </div>
          <span
            className="saved-status"
            data-state={p.saveStatus}
            role="status"
          >
            {p.saveStatus === "saved"
              ? "Progress saved"
              : p.saveStatus === "saving"
                ? "Saving progress…"
                : "Saving is unavailable"}
          </span>
        </div>
        <Board
          key={
            p.finding.id +
            ":" +
            p.move +
            ":" +
            p.grading +
            ":" +
            p.promotion.join("") +
            ":" +
            p.revealed
          }
          fen={fen}
          orientation={p.orientation}
          interactive={
            !p.grading && !p.revealed && !p.move && !p.promotion.length
          }
          onMove={p.onDrag}
          lastMove={shownMove || undefined}
        />
        <p className="board-instruction">
          {p.revealed
            ? "The highlighted move is the choice shown on the board."
            : p.move
              ? `You chose ${selected?.san ?? p.move}. Check it, or use Undo to choose again.`
              : "Drag a piece to a marked square, or select the piece and its destination."}
        </p>
      </div>
      <aside className="practice-panel" aria-labelledby="practice-question">
        <span className="section-label">Your turn to apply it</span>
        <h2 id="practice-question">
          {p.revealed
            ? p.accepted
              ? "Good choice. Keep the idea."
              : "Here’s a choice to learn from."
            : "What would you play here?"}
        </h2>
        {!p.revealed ? (
          <>
            <p>
              This is the moment before a mistake in your games. Find a move you
              would choose now.
            </p>
            {p.promotion.length > 0 ? (
              <div
                className="promotion-panel"
                ref={promotions}
                role="group"
                aria-labelledby="promotion-heading"
              >
                <h3 id="promotion-heading">Choose your promotion piece</h3>
                <div className="button-row">
                  {p.promotion.map((m) => (
                    <button key={m} onClick={() => p.onMove(m)}>
                      {
                        { q: "Queen", r: "Rook", b: "Bishop", n: "Knight" }[
                          m[4]
                        ]
                      }
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="move-choice">
                  <div>
                    <span className="small">Your choice</span>
                    <output aria-label="Selected move" data-uci={p.move}>
                      {selected?.san ?? "Drag a piece on the board"}
                    </output>
                  </div>
                  {p.move && (
                    <button onClick={() => p.onMove("")} disabled={p.grading}>
                      Undo
                    </button>
                  )}
                </div>
                <button
                  className="primary full"
                  disabled={!selected || p.grading}
                  onClick={p.onCheck}
                >
                  {p.grading ? (
                    <>
                      <span className="spinner" aria-hidden="true" />
                      Checking your move…
                    </>
                  ) : (
                    "Check my move"
                  )}
                </button>
              </>
            )}
            {p.feedback && (
              <div
                className={"practice-feedback " + (p.verdict ?? "hint")}
                role="status"
              >
                <strong>
                  {p.verdict === "retry"
                    ? "Try another choice"
                    : p.verdict === "inconclusive"
                      ? "The result is uncertain"
                      : "A useful next step"}
                </strong>
                <p>{p.feedback}</p>
              </div>
            )}
            <details className="practice-tools">
              <summary>Hint and other options</summary>
              <div className="hint-note">
                <strong>Look for this</strong>
                <p>{CONCEPTS[p.finding.concept].hint}</p>
              </div>
              <label htmlFor="typed-move">Type a move, then press Enter</label>
              <input
                id="typed-move"
                name="typedMove"
                aria-label="Type a move"
                value={typedMove}
                onChange={(e) => setTypedMove(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    applyTypedMove();
                  }
                }}
                placeholder="Nf3 or e2e4…"
                autoComplete="off"
                spellCheck={false}
                disabled={p.grading}
              />
              {moveError && (
                <p role="alert" className="field-error">
                  {moveError}
                </p>
              )}
              <button onClick={p.onReveal} disabled={p.grading}>
                Show answer and explanation
              </button>
            </details>
          </>
        ) : (
          <>
            <div
              className={
                "answer-status " + (p.accepted ? "accepted" : "revealed")
              }
              role="status"
            >
              <strong>
                {p.accepted
                  ? "Your move passed both checks"
                  : "Answer revealed for review"}
              </strong>
              <p>
                {p.accepted
                  ? "The engine considers your choice close to its best option."
                  : "Following the answer is still useful. Compare the line before moving on."}
              </p>
            </div>
            <dl className="move-comparison">
              <div>
                <dt>Your original move</dt>
                <dd>{p.finding.playedSan}</dd>
              </div>
              <div>
                <dt>Engine’s choice</dt>
                <dd>{p.finding.bestSan}</dd>
              </div>
            </dl>
            <details>
              <summary>Why this helps</summary>
              <p>{findingExplanation(p.finding)}</p>
            </details>
            <div className="habit">
              <strong>Remember this next game</strong>
              <p>{CONCEPTS[p.finding.concept].hint}</p>
            </div>
            <button className="primary full" onClick={p.onNext}>
              {p.index + 1 === p.total ? "Finish practice" : "Next position"}
            </button>
            <button className="text-action" onClick={p.onReview}>
              Compare both lines
            </button>
          </>
        )}
      </aside>
    </section>
  );
}
