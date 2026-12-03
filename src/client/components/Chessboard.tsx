import { useEffect, useRef } from "react";
import { Chessground } from "chessground";
import type { Api } from "chessground/api";
import type { Key } from "chessground/types";
import type { PieceColor } from "../../shared/types.js";

interface ChessboardProps {
  fen: string;
  turn: PieceColor;
  orientation?: PieceColor;
  legalDests: Map<string, string[]>;
  lastMove: [string, string] | null;
  onMove: (from: string, to: string) => void;
}

export function Chessboard({
  fen,
  turn,
  orientation = "white",
  legalDests,
  lastMove,
  onMove,
}: ChessboardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const groundRef = useRef<Api | null>(null);
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  useEffect(() => {
    if (!containerRef.current) {
      return;
    }

    const ground = Chessground(containerRef.current, {
      fen,
      orientation,
      turnColor: turn,
      lastMove: lastMove ? ([lastMove[0] as Key, lastMove[1] as Key]) : undefined,
      movable: {
        free: false,
        color: turn,
        dests: legalDests as Map<Key, Key[]>,
        showDests: true,
        events: {
          after: (orig, dest) => {
            onMoveRef.current(orig, dest);
          },
        },
      },
      drawable: {
        enabled: true,
        visible: true,
        eraseOnClick: true,
      },
      highlight: {
        lastMove: true,
        check: true,
      },
    });

    groundRef.current = ground;
    return () => {
      ground.destroy();
      groundRef.current = null;
    };
  }, []);

  useEffect(() => {
    groundRef.current?.set({
      fen,
      orientation,
      turnColor: turn,
      lastMove: lastMove ? ([lastMove[0] as Key, lastMove[1] as Key]) : undefined,
      movable: {
        free: false,
        color: turn,
        dests: legalDests as Map<Key, Key[]>,
        showDests: true,
      },
    });
  }, [fen, turn, orientation, legalDests, lastMove]);

  return (
    <div
      className="board-container"
      onContextMenu={(event) => event.preventDefault()}
    >
      <div ref={containerRef} className="chessground-mount" />
    </div>
  );
}
