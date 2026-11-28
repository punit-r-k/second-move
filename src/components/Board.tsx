"use client";
import { useEffect, useRef, useId } from "react";
import { Chessground } from "@lichess-org/chessground";
import type { Api } from "@lichess-org/chessground/api";
import type { Key } from "@lichess-org/chessground/types";
import { Chess } from "chess.js";
import type { Color } from "@/lib/types";
export default function Board({
  fen,
  orientation = "w",
  interactive = false,
  onMove,
  lastMove,
}: {
  fen: string;
  orientation?: Color;
  interactive?: boolean;
  onMove?: (from: string, to: string) => void;
  lastMove?: string;
}) {
  const element = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const callback = useRef(onMove);
  const descriptionId = useId();
  const descriptionBoard = new Chess(fen);
  const pieceNames = {
    p: "pawn",
    n: "knight",
    b: "bishop",
    r: "rook",
    q: "queen",
    k: "king",
  };
  const describe = (color: "w" | "b") =>
    descriptionBoard
      .board()
      .flat()
      .filter((p) => p?.color === color)
      .map((p) => `${pieceNames[p!.type]} on ${p!.square}`)
      .join(", ");
  callback.current = onMove;
  useEffect(() => {
    if (!element.current) return;
    api.current = Chessground(element.current, {
      fen,
      orientation: orientation === "w" ? "white" : "black",
      coordinates: true,
      animation: {
        enabled: !matchMedia("(prefers-reduced-motion: reduce)").matches,
        duration: 180,
      },
      drawable: { enabled: false },
      premovable: { enabled: false },
      movable: {
        free: false,
        events: { after: (from, to) => callback.current?.(from, to) },
      },
      viewOnly: !interactive,
    });
    const resize = new ResizeObserver(() => api.current?.redrawAll());
    resize.observe(element.current);
    return () => {
      resize.disconnect();
      api.current?.destroy();
    };
  }, [interactive]);
  useEffect(() => {
    const board = new Chess(fen);
    const dests = new Map<Key, Key[]>();
    if (interactive)
      for (const move of board.moves({ verbose: true })) {
        const list = dests.get(move.from as Key) ?? [];
        if (!list.includes(move.to as Key)) list.push(move.to as Key);
        dests.set(move.from as Key, list);
      }
    api.current?.set({
      fen,
      orientation: orientation === "w" ? "white" : "black",
      turnColor: board.turn() === "w" ? "white" : "black",
      check: board.isCheck(),
      lastMove: lastMove
        ? [lastMove.slice(0, 2) as Key, lastMove.slice(2, 4) as Key]
        : undefined,
      viewOnly: !interactive,
      movable: {
        free: false,
        color: interactive
          ? board.turn() === "w"
            ? "white"
            : "black"
          : undefined,
        dests,
      },
      draggable: { enabled: interactive },
      selectable: { enabled: interactive },
    });
  }, [fen, orientation, interactive, lastMove]);
  return (
    <div className="board-shell">
      <div
        ref={element}
        className="cg-wrap"
        aria-label={`Chessboard, ${orientation === "w" ? "White" : "Black"} at bottom`}
        role="img"
        aria-describedby={descriptionId}
      />
      <p id={descriptionId} className="sr-only">
        {descriptionBoard.turn() === "w" ? "White" : "Black"} to move. White:{" "}
        {describe("w")}. Black: {describe("b")}.
      </p>
    </div>
  );
}
