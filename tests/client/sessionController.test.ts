import { describe, expect, it } from "vitest";
import { createSessionController } from "../../src/client/sessionController.js";
import type { OpeningTree } from "../../src/shared/types.js";

const SAMPLE_TREE: OpeningTree = {
  openingId: "italian-game",
  openingName: "italian-game",
  root: {
    id: "root",
    san: null,
    uci: null,
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    ply: 0,
    children: [
      {
        id: "e4",
        san: "e4",
        uci: "e2e4",
        fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
        ply: 1,
        children: [
          {
            id: "e4/e5",
            san: "e5",
            uci: "e7e5",
            fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
            ply: 2,
            children: [],
          },
        ],
      },
    ],
  },
};

describe("Session State Controller seam", () => {
  it("initializes at the root of an Opening Tree with legal destinations", () => {
    const controller = createSessionController(SAMPLE_TREE);
    const state = controller.getState();

    expect(state.openingId).toBe("italian-game");
    expect(state.fen).toBe("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
    expect(state.turn).toBe("white");
    expect(state.currentNode?.id).toBe("root");
    expect(state.legalDests.get("e2")).toEqual(expect.arrayContaining(["e3", "e4"]));
    expect(state.moveHistory).toEqual([]);
  });

  it("applies legal book moves and advances along the Opening Tree", () => {
    const controller = createSessionController(SAMPLE_TREE);

    const first = controller.playMove("e2", "e4");
    expect(first.accepted).toBe(true);
    expect(first.san).toBe("e4");

    const stateAfterE4 = controller.getState();
    expect(stateAfterE4.turn).toBe("black");
    expect(stateAfterE4.currentNode?.id).toBe("e4");
    expect(stateAfterE4.lastMove).toEqual(["e2", "e4"]);
    expect(stateAfterE4.moveHistory).toEqual(["e4"]);

    const second = controller.playMove("e7", "e5");
    expect(second.accepted).toBe(true);
    expect(controller.getState().currentNode?.id).toBe("e4/e5");
  });

  it("rejects illegal chess moves without changing board state", () => {
    const controller = createSessionController(SAMPLE_TREE);
    const before = controller.getState();

    const result = controller.playMove("e2", "e5");
    expect(result.accepted).toBe(false);

    const after = controller.getState();
    expect(after.fen).toBe(before.fen);
    expect(after.turn).toBe("white");
    expect(after.currentNode?.id).toBe("root");
    expect(after.moveHistory).toEqual([]);
  });

  it("allows legal off-tree moves and resets back to the root", () => {
    const controller = createSessionController(SAMPLE_TREE);

    const result = controller.playMove("d2", "d4");
    expect(result.accepted).toBe(true);
    expect(controller.getState().currentNode).toBeNull();
    expect(controller.getState().moveHistory).toEqual(["d4"]);

    controller.reset();
    const resetState = controller.getState();
    expect(resetState.currentNode?.id).toBe("root");
    expect(resetState.moveHistory).toEqual([]);
    expect(resetState.lastMove).toBeNull();
    expect(resetState.turn).toBe("white");
  });
});
