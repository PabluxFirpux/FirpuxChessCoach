import { Chess } from "chess.js";
import type { OpeningTree, OpeningTreeNode, PieceColor, PromotionPiece } from "../shared/types.js";

export type SessionMode = "practice" | "study";

export interface HintArrow {
  from: string;
  to: string;
  san: string;
  promotion?: PromotionPiece;
}

export interface OffBookFeedback {
  san: string;
  from: string;
  to: string;
  promotion?: PromotionPiece;
  attemptId: number;
}

export interface SessionState {
  openingId: string;
  openingName: string;
  mode: SessionMode;
  playerColor: PieceColor;
  orientation: PieceColor;
  fen: string;
  turn: PieceColor;
  currentNode: OpeningTreeNode;
  legalDests: Map<string, string[]>;
  lastMove: [string, string] | null;
  moveHistory: string[];
  awaitingOpponentMove: boolean;
  isLineComplete: boolean;
  canStepBack: boolean;
  offBookFeedback: OffBookFeedback | null;
  hintArrows: HintArrow[];
  boardRevision: number;
}

export interface MoveResult {
  accepted: boolean;
  san?: string;
  reason?: "illegal" | "off-book" | "not-player-turn" | "line-complete" | "promotion-required";
}

export interface SessionControllerOptions {
  mode?: SessionMode;
  playerColor?: PieceColor;
  rng?: () => number;
}

export interface SessionController {
  getState(): SessionState;
  setMode(mode: SessionMode): void;
  setPlayerColor(color: PieceColor): void;
  isPromotionMove(from: string, to: string): boolean;
  playMove(from: string, to: string, promotion?: PromotionPiece): MoveResult;
  playOpponentMove(): MoveResult;
  requestHint(): HintArrow[];
  stepBack(): boolean;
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

function pickRandomChild(children: OpeningTreeNode[], rng: () => number): OpeningTreeNode {
  const raw = rng();
  const clamped = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 1 - Number.EPSILON) : 0;
  const index = Math.floor(clamped * children.length);
  return children[index]!;
}

export function createSessionController(
  tree: OpeningTree,
  options: SessionControllerOptions = {},
): SessionController {
  const rng = options.rng ?? Math.random;
  let mode: SessionMode = options.mode ?? "practice";
  let playerColor: PieceColor = options.playerColor ?? "white";
  let orientation: PieceColor = playerColor;
  let chess = new Chess(tree.root.fen);
  let nodePath: OpeningTreeNode[] = [tree.root];
  let lastMove: [string, string] | null = null;
  let moveHistory: string[] = [];
  let offBookFeedback: OffBookFeedback | null = null;
  let hintArrows: HintArrow[] = [];
  let boardRevision = 0;
  let offBookAttemptCounter = 0;

  function currentNode(): OpeningTreeNode {
    return nodePath[nodePath.length - 1]!;
  }

  function currentTurn(): PieceColor {
    return chess.turn() === "w" ? "white" : "black";
  }

  function checkIsPromotionMove(from: string, to: string): boolean {
    return chess
      .moves({ verbose: true })
      .some((m) => m.from === from && m.to === to && Boolean(m.promotion));
  }

  function applyTreeChild(child: OpeningTreeNode): string {
    const moveArg = child.uci
      ? {
          from: child.uci.slice(0, 2),
          to: child.uci.slice(2, 4),
          promotion: (child.uci.slice(4) || undefined) as PromotionPiece | undefined,
        }
      : child.san!;
    const applied = chess.move(moveArg);
    nodePath.push(child);
    lastMove = [applied.from, applied.to];
    moveHistory.push(applied.san);
    offBookFeedback = null;
    hintArrows = [];
    boardRevision += 1;
    return applied.san;
  }

  function resetPracticeLine(): void {
    chess = new Chess(tree.root.fen);
    nodePath = [tree.root];
    lastMove = null;
    moveHistory = [];
    offBookFeedback = null;
    hintArrows = [];
    boardRevision += 1;

    if (mode === "practice" && playerColor === "black" && tree.root.children.length > 0) {
      const openingMove = pickRandomChild(tree.root.children, rng);
      applyTreeChild(openingMove);
    }
  }

  function getStepBackPlies(): number {
    if (nodePath.length <= 1) {
      return 0;
    }
    if (mode === "study") {
      return 1;
    }
    // In Practice Mode, step back to the most recent ancestor where it is the player's turn.
    const steps = currentTurn() === playerColor ? 2 : 1;
    return nodePath.length - 1 >= steps ? steps : 0;
  }

  function syncLastMoveFromHistory(): void {
    const verboseHistory = chess.history({ verbose: true });
    const latest = verboseHistory[verboseHistory.length - 1];
    lastMove = latest ? [latest.from, latest.to] : null;
  }

  resetPracticeLine();

  return {
    getState(): SessionState {
      const node = currentNode();
      const turn = currentTurn();
      const isLineComplete = mode === "practice" && node.children.length === 0;
      const awaitingOpponentMove =
        mode === "practice" && !isLineComplete && turn !== playerColor;
      const canMove =
        mode === "study" || (!isLineComplete && !awaitingOpponentMove);

      return {
        openingId: tree.openingId,
        openingName: tree.openingName,
        mode,
        playerColor,
        orientation,
        fen: chess.fen(),
        turn,
        currentNode: node,
        legalDests: canMove ? computeLegalDests(chess) : new Map(),
        lastMove,
        moveHistory: [...moveHistory],
        awaitingOpponentMove,
        isLineComplete,
        canStepBack: getStepBackPlies() > 0,
        offBookFeedback,
        hintArrows: [...hintArrows],
        boardRevision,
      };
    },

    setMode(nextMode: SessionMode): void {
      if (nextMode === mode) {
        return;
      }
      mode = nextMode;
      offBookFeedback = null;
      hintArrows = [];
      if (nextMode === "practice") {
        orientation = playerColor;
        resetPracticeLine();
      } else {
        boardRevision += 1;
      }
    },

    setPlayerColor(color: PieceColor): void {
      playerColor = color;
      orientation = color;
      resetPracticeLine();
    },

    isPromotionMove(from: string, to: string): boolean {
      return checkIsPromotionMove(from, to);
    },

    playMove(from: string, to: string, promotion?: PromotionPiece): MoveResult {
      const node = currentNode();
      if (mode === "practice") {
        if (node.children.length === 0) {
          boardRevision += 1;
          return { accepted: false, reason: "line-complete" };
        }
        if (currentTurn() !== playerColor) {
          boardRevision += 1;
          return { accepted: false, reason: "not-player-turn" };
        }
      }

      if (checkIsPromotionMove(from, to) && !promotion) {
        boardRevision += 1;
        return { accepted: false, reason: "promotion-required" };
      }

      try {
        const applied = chess.move(promotion ? { from, to, promotion } : { from, to });
        const uci = `${applied.from}${applied.to}${applied.promotion ?? ""}`;
        const matched = node.children.find(
          (child) => child.uci === uci || child.san === applied.san,
        );
        if (!matched) {
          chess.undo();
          boardRevision += 1;
          if (mode === "practice") {
            offBookAttemptCounter += 1;
            offBookFeedback = {
              san: applied.san,
              from: applied.from,
              to: applied.to,
              ...(applied.promotion ? { promotion: applied.promotion as PromotionPiece } : {}),
              attemptId: offBookAttemptCounter,
            };
          }
          return { accepted: false, reason: "off-book", san: applied.san };
        }
        nodePath.push(matched);
        lastMove = [applied.from, applied.to];
        moveHistory.push(applied.san);
        offBookFeedback = null;
        hintArrows = [];
        boardRevision += 1;
        return { accepted: true, san: applied.san };
      } catch {
        boardRevision += 1;
        return { accepted: false, reason: "illegal" };
      }
    },

    playOpponentMove(): MoveResult {
      const node = currentNode();
      if (mode !== "practice" || currentTurn() === playerColor) {
        return { accepted: false, reason: "not-player-turn" };
      }
      if (node.children.length === 0) {
        return { accepted: false, reason: "line-complete" };
      }
      const chosen = pickRandomChild(node.children, rng);
      const san = applyTreeChild(chosen);
      return { accepted: true, san };
    },

    requestHint(): HintArrow[] {
      const node = currentNode();
      if (mode !== "practice" || currentTurn() !== playerColor || node.children.length === 0) {
        hintArrows = [];
        return [];
      }

      const arrows: HintArrow[] = [];
      for (const child of node.children) {
        if (!child.uci || child.uci.length < 4) continue;
        const promotion = child.uci.length >= 5 ? (child.uci[4] as PromotionPiece) : undefined;
        arrows.push({
          from: child.uci.slice(0, 2),
          to: child.uci.slice(2, 4),
          san: child.san ?? child.uci,
          ...(promotion ? { promotion } : {}),
        });
      }
      hintArrows = arrows;
      return [...arrows];
    },

    stepBack(): boolean {
      const plies = getStepBackPlies();
      if (plies === 0) {
        return false;
      }
      for (let i = 0; i < plies; i += 1) {
        chess.undo();
        nodePath.pop();
        moveHistory.pop();
      }
      syncLastMoveFromHistory();
      offBookFeedback = null;
      hintArrows = [];
      boardRevision += 1;
      return true;
    },

    reset(): void {
      resetPracticeLine();
    },
  };
}
