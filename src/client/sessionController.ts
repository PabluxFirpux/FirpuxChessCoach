import { Chess } from "chess.js";
import type { OpeningTree, OpeningTreeNode, PieceColor, PromotionPiece } from "../shared/types.js";

export interface SessionState {
  openingId: string;
  openingName: string;
  fen: string;
  turn: PieceColor;
  currentNode: OpeningTreeNode | null;
  legalDests: Map<string, string[]>;
  lastMove: [string, string] | null;
  moveHistory: string[];
}

export interface MoveResult {
  accepted: boolean;
  san?: string;
}

export interface SessionController {
  getState(): SessionState;
  playMove(from: string, to: string, promotion?: PromotionPiece): MoveResult;
  reset(): void;
}

function computeLegalDests(chess: Chess): Map<string, string[]> {
  const dests = new Map<string, string[]>();
  for (const move of chess.moves({ verbose: true })) {
    const targets = dests.get(move.from);
    if (targets) {
      if (!targets.includes(move.to)) {
        targets.push(move.to);
      }
    } else {
      dests.set(move.from, [move.to]);
    }
  }
  return dests;
}

export function createSessionController(tree: OpeningTree): SessionController {
  let chess = new Chess(tree.root.fen);
  let currentNode: OpeningTreeNode | null = tree.root;
  let lastMove: [string, string] | null = null;
  let moveHistory: string[] = [];

  return {
    getState(): SessionState {
      return {
        openingId: tree.openingId,
        openingName: tree.openingName,
        fen: chess.fen(),
        turn: chess.turn() === "w" ? "white" : "black",
        currentNode,
        legalDests: computeLegalDests(chess),
        lastMove,
        moveHistory: [...moveHistory],
      };
    },

    playMove(from: string, to: string, promotion?: PromotionPiece): MoveResult {
      try {
        const applied = chess.move({ from, to, promotion: promotion ?? "q" });
        const uci = `${applied.from}${applied.to}${applied.promotion ?? ""}`;
        lastMove = [applied.from, applied.to];
        moveHistory.push(applied.san);

        if (currentNode) {
          currentNode =
            currentNode.children.find(
              (child) => child.san === applied.san || child.uci === uci,
            ) ?? null;
        }

        return { accepted: true, san: applied.san };
      } catch {
        return { accepted: false };
      }
    },

    reset(): void {
      chess = new Chess(tree.root.fen);
      currentNode = tree.root;
      lastMove = null;
      moveHistory = [];
    },
  };
}
