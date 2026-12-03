import { describe, expect, it } from "vitest";
import { createSessionController } from "../../src/client/sessionController.js";
import type { OpeningTree } from "../../src/shared/types.js";

const BRANCHING_TREE: OpeningTree = {
  openingId: "italian-game",
  openingName: "italian-game",
  root: {
    id: "root",
    san: null,
    uci: null,
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    ply: 0,
    nags: [],
    comments: [{ text: "Start with 1. e4 or 1. d4.", sources: ["intro.pgn"] }],
    shapes: [{ kind: "arrow", color: "green", from: "e2", to: "e4" }],
    children: [
      {
        id: "e4",
        san: "e4",
        uci: "e2e4",
        fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
        ply: 1,
        nags: ["!"],
        comments: [{ text: "Controls d5 and f5.", sources: ["giuoco.pgn"] }],
        shapes: [{ kind: "circle", color: "green", from: "e4" }],
        children: [
          {
            id: "e4/e5",
            san: "e5",
            uci: "e7e5",
            fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
            ply: 2,
            nags: [],
            comments: [{ text: "Classical response.", sources: ["giuoco.pgn"] }],
            shapes: [{ kind: "arrow", color: "red", from: "e5", to: "d4" }],
            children: [
              {
                id: "e4/e5/Nf3",
                san: "Nf3",
                uci: "g1f3",
                fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2",
                ply: 3,
                nags: ["!"],
                comments: [{ text: "Attacks e5 immediately.", sources: ["giuoco.pgn"] }],
                shapes: [{ kind: "arrow", color: "green", from: "f3", to: "e5" }],
                children: [],
              },
              {
                id: "e4/e5/Bc4",
                san: "Bc4",
                uci: "f1c4",
                fen: "rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 2",
                ply: 3,
                nags: ["!?"],
                comments: [],
                shapes: [],
                children: [],
              },
            ],
          },
          {
            id: "e4/c5",
            san: "c5",
            uci: "c7c5",
            fen: "rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
            ply: 2,
            nags: [],
            comments: [],
            shapes: [],
            children: [],
          },
        ],
      },
      {
        id: "d4",
        san: "d4",
        uci: "d2d4",
        fen: "rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1",
        ply: 1,
        nags: [],
        comments: [],
        shapes: [],
        children: [],
      },
    ],
  },
};

const PROMOTION_TREE: OpeningTree = {
  openingId: "promotion-drill",
  openingName: "promotion-drill",
  root: {
    id: "root",
    san: null,
    uci: null,
    fen: "4k3/P7/8/8/8/8/8/4K3 w - - 0 1",
    ply: 0,
    nags: [],
    comments: [],
    shapes: [],
    children: [
      {
        id: "a8=N+",
        san: "a8=N",
        uci: "a7a8n",
        fen: "N3k3/8/8/8/8/8/8/4K3 b - - 0 1",
        ply: 1,
        nags: ["!!"],
        comments: [],
        shapes: [],
        children: [],
      },
    ],
  },
};

describe("Session State Controller seam — Practice Mode", () => {
  it("defaults to Practice Mode as White oriented to White at the root", () => {
    const controller = createSessionController(BRANCHING_TREE);
    const state = controller.getState();

    expect(state.mode).toBe("practice");
    expect(state.playerColor).toBe("white");
    expect(state.orientation).toBe("white");
    expect(state.openingId).toBe("italian-game");
    expect(state.fen).toBe("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
    expect(state.turn).toBe("white");
    expect(state.currentNode.id).toBe("root");
    expect(state.awaitingOpponentMove).toBe(false);
    expect(state.isLineComplete).toBe(false);
    expect(state.legalDests.get("e2")).toEqual(expect.arrayContaining(["e3", "e4"]));
    expect(state.moveHistory).toEqual([]);
  });

  it("orients to Black and immediately auto-plays White's first random book move when starting as Black", () => {
    const controller = createSessionController(BRANCHING_TREE, {
      playerColor: "black",
      rng: () => 0.75, // picks second root child: d4
    });
    const state = controller.getState();

    expect(state.playerColor).toBe("black");
    expect(state.orientation).toBe("black");
    expect(state.currentNode.id).toBe("d4");
    expect(state.turn).toBe("black");
    expect(state.lastMove).toEqual(["d2", "d4"]);
    expect(state.moveHistory).toEqual(["d4"]);
    expect(state.isLineComplete).toBe(true);
    expect(state.awaitingOpponentMove).toBe(false);
  });

  it("switches side between White and Black and auto-plays White's first move when selecting Black", () => {
    const controller = createSessionController(BRANCHING_TREE, {
      rng: () => 0.1, // picks first root child: e4
    });

    controller.setPlayerColor("black");
    const blackState = controller.getState();
    expect(blackState.playerColor).toBe("black");
    expect(blackState.orientation).toBe("black");
    expect(blackState.currentNode.id).toBe("e4");
    expect(blackState.turn).toBe("black");
    expect(blackState.moveHistory).toEqual(["e4"]);
    expect(blackState.isLineComplete).toBe(false);
    expect(blackState.legalDests.get("e7")).toEqual(expect.arrayContaining(["e6", "e5"]));

    controller.setPlayerColor("white");
    const whiteState = controller.getState();
    expect(whiteState.playerColor).toBe("white");
    expect(whiteState.orientation).toBe("white");
    expect(whiteState.currentNode.id).toBe("root");
    expect(whiteState.turn).toBe("white");
    expect(whiteState.moveHistory).toEqual([]);
  });

  it("accepts any valid child move in the Opening Tree on the player's turn", () => {
    const controllerA = createSessionController(BRANCHING_TREE);
    const resE4 = controllerA.playMove("e2", "e4");
    expect(resE4).toEqual({ accepted: true, san: "e4" });
    expect(controllerA.getState().currentNode.id).toBe("e4");
    expect(controllerA.getState().awaitingOpponentMove).toBe(true);
    expect(controllerA.getState().legalDests.size).toBe(0);

    const controllerB = createSessionController(BRANCHING_TREE);
    const resD4 = controllerB.playMove("d2", "d4");
    expect(resD4).toEqual({ accepted: true, san: "d4" });
    expect(controllerB.getState().currentNode.id).toBe("d4");
    expect(controllerB.getState().isLineComplete).toBe(true);
    expect(controllerB.getState().awaitingOpponentMove).toBe(false);
  });

  it("rejects an Off-Book Move without advancing the position and records feedback", () => {
    const controller = createSessionController(BRANCHING_TREE);
    const before = controller.getState();

    const firstOffBook = controller.playMove("c2", "c4");
    expect(firstOffBook).toEqual({ accepted: false, reason: "off-book", san: "c4" });

    const afterFirst = controller.getState();
    expect(afterFirst.fen).toBe(before.fen);
    expect(afterFirst.currentNode.id).toBe("root");
    expect(afterFirst.moveHistory).toEqual([]);
    expect(afterFirst.boardRevision).toBeGreaterThan(before.boardRevision);
    expect(afterFirst.offBookFeedback).toEqual({
      san: "c4",
      from: "c2",
      to: "c4",
      attemptId: 1,
    });

    // Playing the same off-book move again increments attemptId and boardRevision
    const secondOffBook = controller.playMove("c2", "c4");
    expect(secondOffBook.accepted).toBe(false);
    const afterSecond = controller.getState();
    expect(afterSecond.offBookFeedback?.attemptId).toBe(2);
    expect(afterSecond.boardRevision).toBeGreaterThan(afterFirst.boardRevision);

    // Playing a valid book move clears offBookFeedback
    const valid = controller.playMove("e2", "e4");
    expect(valid.accepted).toBe(true);
    expect(controller.getState().offBookFeedback).toBeNull();
  });

  it("rejects illegal moves and moves attempted when it is not the player's turn", () => {
    const controller = createSessionController(BRANCHING_TREE);
    const illegal = controller.playMove("e2", "e5");
    expect(illegal).toEqual({ accepted: false, reason: "illegal" });
    expect(controller.getState().offBookFeedback).toBeNull();

    controller.playMove("e2", "e4");
    // Now awaiting opponent's move
    const outOfTurn = controller.playMove("e7", "e5");
    expect(outOfTurn).toEqual({ accepted: false, reason: "not-player-turn" });
    expect(controller.getState().currentNode.id).toBe("e4");
  });

  it("picks opponent responses uniformly at random among immediate children and detects leaf completion", () => {
    const controllerFirst = createSessionController(BRANCHING_TREE, {
      rng: () => 0.0, // picks e5 (index 0)
    });
    controllerFirst.playMove("e2", "e4");
    expect(controllerFirst.getState().awaitingOpponentMove).toBe(true);

    const oppFirst = controllerFirst.playOpponentMove();
    expect(oppFirst).toEqual({ accepted: true, san: "e5" });
    const stateAfterE5 = controllerFirst.getState();
    expect(stateAfterE5.currentNode.id).toBe("e4/e5");
    expect(stateAfterE5.turn).toBe("white");
    expect(stateAfterE5.awaitingOpponentMove).toBe(false);
    expect(stateAfterE5.isLineComplete).toBe(false);

    // Player plays Nf3 to reach a leaf node
    const playerSecond = controllerFirst.playMove("g1", "f3");
    expect(playerSecond).toEqual({ accepted: true, san: "Nf3" });
    expect(controllerFirst.getState().isLineComplete).toBe(true);
    expect(controllerFirst.getState().awaitingOpponentMove).toBe(false);

    // Different RNG value selects second child (c5), which is itself a leaf
    const controllerSecond = createSessionController(BRANCHING_TREE, {
      rng: () => 0.99, // picks c5 (index 1)
    });
    controllerSecond.playMove("e2", "e4");
    const oppSecond = controllerSecond.playOpponentMove();
    expect(oppSecond).toEqual({ accepted: true, san: "c5" });
    expect(controllerSecond.getState().currentNode.id).toBe("e4/c5");
    expect(controllerSecond.getState().isLineComplete).toBe(true);
    expect(controllerSecond.getState().legalDests.size).toBe(0);
  });

  it("generates hint arrows for all valid book moves at the current node without advancing the board", () => {
    const controller = createSessionController(BRANCHING_TREE, {
      rng: () => 0.0,
    });
    controller.playMove("e2", "e4");
    controller.playOpponentMove(); // e5 -> children are Nf3 and Bc4

    const beforeFen = controller.getState().fen;
    const hints = controller.requestHint();

    expect(hints).toEqual([
      { from: "g1", to: "f3", san: "Nf3" },
      { from: "f1", to: "c4", san: "Bc4" },
    ]);
    expect(controller.getState().hintArrows).toEqual(hints);
    expect(controller.getState().fen).toBe(beforeFen);
    expect(controller.getState().currentNode.id).toBe("e4/e5");

    // Playing a valid move clears hint arrows
    controller.playMove("f1", "c4");
    expect(controller.getState().hintArrows).toEqual([]);
  });

  it("detects pawn promotions, requires explicit promotion piece, and checks the chosen promotion against the Opening Tree", () => {
    const controller = createSessionController(PROMOTION_TREE);

    expect(controller.isPromotionMove("a7", "a8")).toBe(true);
    expect(controller.isPromotionMove("e1", "e2")).toBe(false);

    // Omitting promotion piece requires promotion selection before checking book
    const missingPromo = controller.playMove("a7", "a8");
    expect(missingPromo).toEqual({ accepted: false, reason: "promotion-required" });
    expect(controller.getState().currentNode.id).toBe("root");
    expect(controller.getState().offBookFeedback).toBeNull();

    // Promoting to Queen is chess-legal but off-book (tree expects Knight promotion)
    const wrongPromo = controller.playMove("a7", "a8", "q");
    expect(wrongPromo).toEqual({ accepted: false, reason: "off-book", san: "a8=Q+" });
    expect(controller.getState().currentNode.id).toBe("root");
    expect(controller.getState().offBookFeedback?.promotion).toBe("q");

    // Promoting to Knight matches the Opening Tree
    const rightPromo = controller.playMove("a7", "a8", "n");
    expect(rightPromo).toEqual({ accepted: true, san: "a8=N" });
    expect(controller.getState().currentNode.id).toBe("a8=N+");
    expect(controller.getState().isLineComplete).toBe(true);
  });

  it("steps back to the previous player turn in Practice Mode for both White and Black", () => {
    // White reaching a leaf on White's move (e4 -> e5 -> Nf3)
    const whiteController = createSessionController(BRANCHING_TREE, { rng: () => 0.0 });
    expect(whiteController.getState().canStepBack).toBe(false);

    whiteController.playMove("e2", "e4");
    whiteController.playOpponentMove(); // e5
    whiteController.playMove("g1", "f3"); // leaf
    expect(whiteController.getState().isLineComplete).toBe(true);
    expect(whiteController.getState().canStepBack).toBe(true);

    whiteController.stepBack();
    const afterWhiteStepBack = whiteController.getState();
    expect(afterWhiteStepBack.currentNode.id).toBe("e4/e5");
    expect(afterWhiteStepBack.turn).toBe("white");
    expect(afterWhiteStepBack.moveHistory).toEqual(["e4", "e5"]);
    expect(afterWhiteStepBack.lastMove).toEqual(["e7", "e5"]);
    expect(afterWhiteStepBack.isLineComplete).toBe(false);

    // Stepping back again from White's turn at ply 2 returns to root (ply 0)
    whiteController.stepBack();
    expect(whiteController.getState().currentNode.id).toBe("root");
    expect(whiteController.getState().moveHistory).toEqual([]);
    expect(whiteController.getState().lastMove).toBeNull();
    expect(whiteController.getState().canStepBack).toBe(false);

    // Black starting after White auto-plays e4
    const blackController = createSessionController(BRANCHING_TREE, {
      playerColor: "black",
      rng: () => 0.0, // White auto-plays e4
    });
    expect(blackController.getState().currentNode.id).toBe("e4");
    expect(blackController.getState().canStepBack).toBe(false);

    blackController.playMove("c7", "c5"); // leaf
    expect(blackController.getState().isLineComplete).toBe(true);
    expect(blackController.getState().canStepBack).toBe(true);

    blackController.stepBack();
    const afterBlackStepBack = blackController.getState();
    expect(afterBlackStepBack.currentNode.id).toBe("e4");
    expect(afterBlackStepBack.turn).toBe("black");
    expect(afterBlackStepBack.moveHistory).toEqual(["e4"]);
    expect(afterBlackStepBack.lastMove).toEqual(["e2", "e4"]);
    expect(afterBlackStepBack.isLineComplete).toBe(false);
    expect(afterBlackStepBack.canStepBack).toBe(false);
  });

  it("resets a Practice Mode line cleanly and re-rolls White's opening move when playing as Black", () => {
    const rolls = [0.0, 0.9]; // first roll -> e4, second roll -> d4
    let rollIdx = 0;
    const controller = createSessionController(BRANCHING_TREE, {
      playerColor: "black",
      rng: () => rolls[rollIdx++] ?? 0,
    });

    expect(controller.getState().currentNode.id).toBe("e4");
    controller.playMove("a7", "a6"); // off-book
    expect(controller.getState().offBookFeedback).not.toBeNull();
    controller.requestHint();
    expect(controller.getState().hintArrows.length).toBeGreaterThan(0);

    controller.reset();
    const afterReset = controller.getState();
    expect(afterReset.currentNode.id).toBe("d4");
    expect(afterReset.moveHistory).toEqual(["d4"]);
    expect(afterReset.offBookFeedback).toBeNull();
    expect(afterReset.hintArrows).toEqual([]);
  });

  it("switches to Study Mode at the exact current node without losing position", () => {
    const controller = createSessionController(BRANCHING_TREE, { rng: () => 0.0 });
    controller.playMove("e2", "e4");
    controller.playOpponentMove(); // e5
    controller.playMove("g1", "f3"); // leaf e4/e5/Nf3

    const leafBeforeSwitch = controller.getState();
    expect(leafBeforeSwitch.isLineComplete).toBe(true);

    controller.setMode("study");
    const studyState = controller.getState();
    expect(studyState.mode).toBe("study");
    expect(studyState.currentNode.id).toBe("e4/e5/Nf3");
    expect(studyState.fen).toBe(leafBeforeSwitch.fen);
    expect(studyState.moveHistory).toEqual(["e4", "e5", "Nf3"]);
    expect(studyState.lastMove).toEqual(["g1", "f3"]);
    expect(studyState.isLineComplete).toBe(false);
    expect(studyState.awaitingOpponentMove).toBe(false);

    // Switching back to Practice Mode starts a fresh Practice line
    controller.setMode("practice");
    const practiceAgain = controller.getState();
    expect(practiceAgain.mode).toBe("practice");
    expect(practiceAgain.currentNode.id).toBe("root");
    expect(practiceAgain.moveHistory).toEqual([]);
  });

  it("hides annotations before a move is played in Practice Mode and reveals them strictly post-move", () => {
    const controller = createSessionController(BRANCHING_TREE, {
      mode: "practice",
      playerColor: "white",
      rng: () => 0.0, // opponent plays e5
    });

    // At root before any move is played: root annotations (which could spoil 1. e4) are hidden
    expect(controller.getState().visibleComments).toEqual([]);
    expect(controller.getState().visibleShapes).toEqual([]);

    // An off-book attempt keeps annotations hidden
    controller.playMove("c2", "c4");
    expect(controller.getState().visibleComments).toEqual([]);
    expect(controller.getState().visibleShapes).toEqual([]);

    // Playing 1. e4 reveals 1. e4's comments and shapes post-move
    controller.playMove("e2", "e4");
    expect(controller.getState().visibleComments).toEqual([
      { text: "Controls d5 and f5.", sources: ["giuoco.pgn"] },
    ]);
    expect(controller.getState().visibleShapes).toEqual([
      { kind: "circle", color: "green", from: "e4" },
    ]);

    // Opponent plays 1... e5: reveals e5's annotations without revealing upcoming 2. Nf3
    controller.playOpponentMove();
    expect(controller.getState().visibleComments).toEqual([
      { text: "Classical response.", sources: ["giuoco.pgn"] },
    ]);
    expect(controller.getState().visibleShapes).toEqual([
      { kind: "arrow", color: "red", from: "e5", to: "d4" },
    ]);

    // Player plays 2. Nf3: reveals 2. Nf3's annotations post-move
    controller.playMove("g1", "f3");
    expect(controller.getState().visibleComments).toEqual([
      { text: "Attacks e5 immediately.", sources: ["giuoco.pgn"] },
    ]);
    expect(controller.getState().visibleShapes).toEqual([
      { kind: "arrow", color: "green", from: "f3", to: "e5" },
    ]);

    // Stepping back to e4/e5 hides 2. Nf3's annotations again
    controller.stepBack();
    expect(controller.getState().visibleComments).toEqual([
      { text: "Classical response.", sources: ["giuoco.pgn"] },
    ]);

    // Stepping back to root hides all annotations again
    controller.stepBack();
    expect(controller.getState().currentNode.id).toBe("root");
    expect(controller.getState().visibleComments).toEqual([]);
    expect(controller.getState().visibleShapes).toEqual([]);
  });

  it("retains the player's post-move annotations when the opponent's reply has none until the player's next move", () => {
    const controller = createSessionController(BRANCHING_TREE, {
      mode: "practice",
      playerColor: "white",
      rng: () => 0.99, // opponent plays c5 (which has no comments or shapes)
    });

    controller.playMove("e2", "e4");
    expect(controller.getState().visibleComments).toEqual([
      { text: "Controls d5 and f5.", sources: ["giuoco.pgn"] },
    ]);
    expect(controller.getState().visibleShapes).toEqual([
      { kind: "circle", color: "green", from: "e4" },
    ]);

    // Opponent responds with 1... c5 (no annotations): 1. e4's annotations stay readable
    controller.playOpponentMove();
    expect(controller.getState().currentNode.id).toBe("e4/c5");
    expect(controller.getState().visibleComments).toEqual([
      { text: "Controls d5 and f5.", sources: ["giuoco.pgn"] },
    ]);
    expect(controller.getState().visibleShapes).toEqual([
      { kind: "circle", color: "green", from: "e4" },
    ]);
  });
});

describe("Session State Controller seam — Study Mode", () => {
  it("lists candidate continuations at the current node in Study Mode and hides them in Practice Mode", () => {
    const practiceController = createSessionController(BRANCHING_TREE, { mode: "practice" });
    expect(practiceController.getState().candidateContinuations).toEqual([]);

    const studyController = createSessionController(BRANCHING_TREE, { mode: "study" });
    const rootState = studyController.getState();
    expect(rootState.mode).toBe("study");
    expect(rootState.currentNode.id).toBe("root");
    expect(rootState.candidateContinuations.map((n) => n.id)).toEqual(["e4", "d4"]);
    expect(rootState.canStepBack).toBe(false);
    expect(rootState.canStepForward).toBe(true);

    // Playing a candidate continuation directly on the board advances the node and updates candidates
    const played = studyController.playMove("e2", "e4");
    expect(played).toEqual({ accepted: true, san: "e4" });
    const afterE4 = studyController.getState();
    expect(afterE4.currentNode.id).toBe("e4");
    expect(afterE4.candidateContinuations.map((n) => n.id)).toEqual(["e4/e5", "e4/c5"]);
    expect(afterE4.canStepBack).toBe(true);
    expect(afterE4.canStepForward).toBe(true);

    // Reaching a leaf clears candidate continuations and disables stepping forward
    studyController.playMove("c7", "c5");
    const leafState = studyController.getState();
    expect(leafState.currentNode.id).toBe("e4/c5");
    expect(leafState.candidateContinuations).toEqual([]);
    expect(leafState.canStepForward).toBe(false);
  });

  it("steps forward along the main continuation and backward to the parent node in Study Mode", () => {
    const controller = createSessionController(BRANCHING_TREE, { mode: "study" });

    expect(controller.stepBack()).toBe(false);

    // Step forward follows children[0]: root -> e4 -> e4/e5 -> e4/e5/Nf3
    expect(controller.stepForward()).toBe(true);
    expect(controller.getState().currentNode.id).toBe("e4");
    expect(controller.getState().moveHistory).toEqual(["e4"]);
    expect(controller.getState().lastMove).toEqual(["e2", "e4"]);

    expect(controller.stepForward()).toBe(true);
    expect(controller.getState().currentNode.id).toBe("e4/e5");
    expect(controller.getState().moveHistory).toEqual(["e4", "e5"]);
    expect(controller.getState().lastMove).toEqual(["e7", "e5"]);

    expect(controller.stepForward()).toBe(true);
    expect(controller.getState().currentNode.id).toBe("e4/e5/Nf3");
    expect(controller.getState().moveHistory).toEqual(["e4", "e5", "Nf3"]);
    expect(controller.getState().lastMove).toEqual(["g1", "f3"]);
    expect(controller.getState().canStepForward).toBe(false);

    // Stepping forward at a leaf returns false without changing state
    expect(controller.stepForward()).toBe(false);
    expect(controller.getState().currentNode.id).toBe("e4/e5/Nf3");

    // Step back returns 1 ply at a time to the parent node
    expect(controller.stepBack()).toBe(true);
    expect(controller.getState().currentNode.id).toBe("e4/e5");
    expect(controller.getState().moveHistory).toEqual(["e4", "e5"]);
    expect(controller.getState().lastMove).toEqual(["e7", "e5"]);
    expect(controller.getState().canStepForward).toBe(true);

    expect(controller.stepBack()).toBe(true);
    expect(controller.getState().currentNode.id).toBe("e4");

    expect(controller.stepBack()).toBe(true);
    expect(controller.getState().currentNode.id).toBe("root");
    expect(controller.getState().lastMove).toBeNull();
    expect(controller.getState().canStepBack).toBe(false);

    // Stepping forward is disallowed in Practice Mode
    controller.setMode("practice");
    expect(controller.getState().canStepForward).toBe(false);
    expect(controller.stepForward()).toBe(false);
    expect(controller.getState().currentNode.id).toBe("root");
  });

  it("jumps directly to any node in the Opening Tree in Study Mode and keeps stepBack in sync", () => {
    const controller = createSessionController(BRANCHING_TREE, { mode: "study" });

    // Jump straight from root to a deep variation node
    expect(controller.jumpToNode("e4/e5/Bc4")).toBe(true);
    const bc4State = controller.getState();
    expect(bc4State.currentNode.id).toBe("e4/e5/Bc4");
    expect(bc4State.fen).toBe("rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 2");
    expect(bc4State.turn).toBe("black");
    expect(bc4State.moveHistory).toEqual(["e4", "e5", "Bc4"]);
    expect(bc4State.lastMove).toEqual(["f1", "c4"]);
    expect(bc4State.canStepBack).toBe(true);
    expect(bc4State.canStepForward).toBe(false);

    // Stepping back after a jump returns to the parent node cleanly
    expect(controller.stepBack()).toBe(true);
    expect(controller.getState().currentNode.id).toBe("e4/e5");
    expect(controller.getState().moveHistory).toEqual(["e4", "e5"]);
    expect(controller.getState().lastMove).toEqual(["e7", "e5"]);

    // Jump across branches to a different subtree (d4)
    expect(controller.jumpToNode("d4")).toBe(true);
    const d4State = controller.getState();
    expect(d4State.currentNode.id).toBe("d4");
    expect(d4State.moveHistory).toEqual(["d4"]);
    expect(d4State.lastMove).toEqual(["d2", "d4"]);
    expect(d4State.turn).toBe("black");

    // Jump back to root
    expect(controller.jumpToNode("root")).toBe(true);
    const rootState = controller.getState();
    expect(rootState.currentNode.id).toBe("root");
    expect(rootState.moveHistory).toEqual([]);
    expect(rootState.lastMove).toBeNull();
    expect(rootState.turn).toBe("white");

    // Unknown node IDs return false without changing state
    expect(controller.jumpToNode("nonexistent/node")).toBe(false);
    expect(controller.getState().currentNode.id).toBe("root");

    // Jumping is disallowed in Practice Mode
    controller.setMode("practice");
    expect(controller.jumpToNode("e4/e5")).toBe(false);
    expect(controller.getState().currentNode.id).toBe("root");
  });

  it("flips board orientation between White and Black without resetting the current node", () => {
    const controller = createSessionController(BRANCHING_TREE, { mode: "study" });
    controller.jumpToNode("e4/e5");
    const beforeFlip = controller.getState();
    expect(beforeFlip.orientation).toBe("white");
    expect(beforeFlip.currentNode.id).toBe("e4/e5");

    controller.flipBoard();
    const afterFirstFlip = controller.getState();
    expect(afterFirstFlip.orientation).toBe("black");
    expect(afterFirstFlip.currentNode.id).toBe("e4/e5");
    expect(afterFirstFlip.fen).toBe(beforeFlip.fen);
    expect(afterFirstFlip.moveHistory).toEqual(["e4", "e5"]);
    expect(afterFirstFlip.lastMove).toEqual(["e7", "e5"]);

    controller.flipBoard();
    const afterSecondFlip = controller.getState();
    expect(afterSecondFlip.orientation).toBe("white");
    expect(afterSecondFlip.currentNode.id).toBe("e4/e5");

    // Flipping is ignored in Practice Mode (board stays oriented to playerColor)
    controller.setMode("practice");
    expect(controller.getState().orientation).toBe("white");
    controller.flipBoard();
    expect(controller.getState().orientation).toBe("white");
  });

  it("preserves exact node, orientation, and enables Study Mode exploration when switching mid-line from Practice Mode", () => {
    const controller = createSessionController(BRANCHING_TREE, {
      mode: "practice",
      playerColor: "black",
      rng: () => 0.0, // White auto-plays e4
    });
    controller.playMove("e7", "e5"); // mid-line node e4/e5, awaiting opponent White's move
    const beforeSwitch = controller.getState();
    expect(beforeSwitch.currentNode.id).toBe("e4/e5");
    expect(beforeSwitch.orientation).toBe("black");
    expect(beforeSwitch.awaitingOpponentMove).toBe(true);

    controller.setMode("study");
    const studyState = controller.getState();
    expect(studyState.mode).toBe("study");
    expect(studyState.currentNode.id).toBe("e4/e5");
    expect(studyState.fen).toBe(beforeSwitch.fen);
    expect(studyState.orientation).toBe("black");
    expect(studyState.moveHistory).toEqual(["e4", "e5"]);
    expect(studyState.awaitingOpponentMove).toBe(false);
    expect(studyState.candidateContinuations.map((n) => n.id)).toEqual([
      "e4/e5/Nf3",
      "e4/e5/Bc4",
    ]);
    expect(studyState.canStepBack).toBe(true);
    expect(studyState.canStepForward).toBe(true);
  });

  it("displays the current node's comments and board shapes immediately as the user navigates in Study Mode", () => {
    const controller = createSessionController(BRANCHING_TREE, { mode: "study" });

    // Root annotations are shown immediately in Study Mode
    const rootState = controller.getState();
    expect(rootState.visibleComments).toEqual([
      { text: "Start with 1. e4 or 1. d4.", sources: ["intro.pgn"] },
    ]);
    expect(rootState.visibleShapes).toEqual([
      { kind: "arrow", color: "green", from: "e2", to: "e4" },
    ]);

    // Stepping forward updates comments and shapes immediately
    controller.stepForward(); // e4
    expect(controller.getState().visibleComments).toEqual([
      { text: "Controls d5 and f5.", sources: ["giuoco.pgn"] },
    ]);
    expect(controller.getState().visibleShapes).toEqual([
      { kind: "circle", color: "green", from: "e4" },
    ]);

    // Jumping directly to a deeper node immediately shows that node's annotations
    controller.jumpToNode("e4/e5/Nf3");
    expect(controller.getState().visibleComments).toEqual([
      { text: "Attacks e5 immediately.", sources: ["giuoco.pgn"] },
    ]);
    expect(controller.getState().visibleShapes).toEqual([
      { kind: "arrow", color: "green", from: "f3", to: "e5" },
    ]);

    // Nodes without annotations return empty arrays
    controller.jumpToNode("e4/e5/Bc4");
    expect(controller.getState().visibleComments).toEqual([]);
    expect(controller.getState().visibleShapes).toEqual([]);
  });
});
