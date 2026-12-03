import { useEffect, useRef } from "react";
import { Chessground } from "chessground";
import type { Api } from "chessground/api";
import type { Config } from "chessground/config";
import type { DrawShape } from "chessground/draw";
import type { Key } from "chessground/types";
import type { BoardShape, PieceColor } from "../../shared/types.js";
import type { HintArrow } from "../sessionController.js";

interface ChessboardProps {
  fen: string;
  turn: PieceColor;
  orientation?: PieceColor;
  legalDests: Map<string, string[]>;
  lastMove: [string, string] | null;
  boardShapes?: BoardShape[];
  hintArrows?: HintArrow[];
  boardRevision?: number;
  disabled?: boolean;
  onMove: (from: string, to: string) => void;
}

function buildBoardConfig({
  fen,
  turn,
  orientation,
  legalDests,
  lastMove,
  disabled,
}: Pick<
  ChessboardProps,
  "fen" | "turn" | "orientation" | "legalDests" | "lastMove" | "disabled"
>): Config {
  const canMove = !disabled && legalDests.size > 0;
  return {
    fen,
    orientation,
    turnColor: turn,
    lastMove: lastMove ? [lastMove[0] as Key, lastMove[1] as Key] : undefined,
    movable: {
      free: false,
      color: canMove ? turn : undefined,
      dests: canMove ? (legalDests as Map<Key, Key[]>) : new Map(),
      showDests: true,
    },
  };
}

function toAutoShapes(
  boardShapes: BoardShape[] | undefined,
  hintArrows: HintArrow[] | undefined,
): DrawShape[] {
  const shapes: DrawShape[] = [];
  if (boardShapes) {
    for (const shape of boardShapes) {
      if (shape.kind === "arrow" && shape.to) {
        shapes.push({
          orig: shape.from as Key,
          dest: shape.to as Key,
          brush: shape.color,
        });
      } else {
        shapes.push({
          orig: shape.from as Key,
          brush: shape.color,
        });
      }
    }
  }
  if (hintArrows) {
    for (const arrow of hintArrows) {
      shapes.push({
        orig: arrow.from as Key,
        dest: arrow.to as Key,
        brush: "green",
      });
    }
  }
  return shapes;
}

export function Chessboard({
  fen,
  turn,
  orientation = "white",
  legalDests,
  lastMove,
  boardShapes,
  hintArrows,
  boardRevision = 0,
  disabled = false,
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

    const baseConfig = buildBoardConfig({
      fen,
      turn,
      orientation,
      legalDests,
      lastMove,
      disabled,
    });
    const ground = Chessground(containerRef.current, {
      ...baseConfig,
      animation: {
        enabled: true,
        duration: 200,
      },
      movable: {
        ...baseConfig.movable,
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
        autoShapes: toAutoShapes(boardShapes, hintArrows),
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
    groundRef.current?.set(
      buildBoardConfig({ fen, turn, orientation, legalDests, lastMove, disabled }),
    );
  }, [fen, turn, orientation, legalDests, lastMove, disabled, boardRevision]);

  useEffect(() => {
    groundRef.current?.setAutoShapes(toAutoShapes(boardShapes, hintArrows));
  }, [boardShapes, hintArrows]);

  return (
    <div
      className="board-container"
      onContextMenu={(event) => event.preventDefault()}
    >
      <div ref={containerRef} className="chessground-mount" />
    </div>
  );
}
