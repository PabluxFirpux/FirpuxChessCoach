import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/server/app.js";
import type {
  OpeningsListResponse,
  OpeningTreeNode,
  OpeningTreeResponse,
} from "../../src/shared/types.js";

function followPath(root: OpeningTreeNode, sans: string[]): OpeningTreeNode {
  let current = root;
  for (const san of sans) {
    const next = current.children.find((child) => child.san === san);
    if (!next) {
      throw new Error(`Expected child move ${san} under node ${current.id}`);
    }
    current = next;
  }
  return current;
}

describe("Backend HTTP API seam (createApp)", () => {
  const tempDirs: string[] = [];
  const servers: Server[] = [];

  function makeTempDir(): string {
    const dir = mkdtempSync(path.join(tmpdir(), "firpux-chess-"));
    tempDirs.push(dir);
    return dir;
  }

  async function startTestServer(openingsDir: string): Promise<string> {
    const app = createApp(openingsDir);
    const server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    servers.push(server);
    const { port } = server.address() as AddressInfo;
    return `http://127.0.0.1:${port}`;
  }

  afterEach(async () => {
    for (const server of servers.splice(0)) {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("throws a clear error when openings directory does not exist", () => {
    const missingDir = path.join(makeTempDir(), "does-not-exist");
    expect(() => createApp(missingDir)).toThrow(/Openings Directory does not exist/i);
  });

  it("throws a clear error when openings path is a file instead of a directory", () => {
    const dir = makeTempDir();
    const filePath = path.join(dir, "not-a-dir.txt");
    writeFileSync(filePath, "hello");
    expect(() => createApp(filePath)).toThrow(/not a directory/i);
  });

  it("lists available Openings containing .pgn files via GET /api/openings", async () => {
    const dir = makeTempDir();
    mkdirSync(path.join(dir, "italian-game"));
    writeFileSync(path.join(dir, "italian-game", "main.pgn"), "1. e4 e5 2. Nf3 Nc6 3. Bc4 *");
    writeFileSync(path.join(dir, "italian-game", "two-knights.pgn"), "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 *");

    mkdirSync(path.join(dir, "sicilian-defense"));
    writeFileSync(path.join(dir, "sicilian-defense", "open.pgn"), "1. e4 c5 2. Nf3 d6 *");

    mkdirSync(path.join(dir, "empty-folder"));
    mkdirSync(path.join(dir, "notes-only"));
    writeFileSync(path.join(dir, "notes-only", "readme.txt"), "not a pgn");

    const baseUrl = await startTestServer(dir);
    const res = await fetch(`${baseUrl}/api/openings`);
    expect(res.status).toBe(200);

    const body = (await res.json()) as OpeningsListResponse;
    expect(body.openingsDirectory).toBe(path.resolve(dir));
    expect(body.openings).toEqual([
      { id: "italian-game", name: "italian-game", pgnCount: 2, children: [] },
      { id: "sicilian-defense", name: "sicilian-defense", pgnCount: 1, children: [] },
    ]);
  });

  it("builds a merged Opening Tree from single-line PGNs via GET /api/openings/tree", async () => {
    const dir = makeTempDir();
    mkdirSync(path.join(dir, "italian-game"));
    writeFileSync(
      path.join(dir, "italian-game", "a-giuoco.pgn"),
      '[Event "Giuoco Piano"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 *',
    );
    writeFileSync(
      path.join(dir, "italian-game", "b-two-knights.pgn"),
      '[Event "Two Knights"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 *',
    );

    const baseUrl = await startTestServer(dir);
    const res = await fetch(`${baseUrl}/api/openings/tree?id=italian-game`);
    expect(res.status).toBe(200);

    const { tree } = (await res.json()) as OpeningTreeResponse;
    expect(tree.openingId).toBe("italian-game");
    expect(tree.root.ply).toBe(0);
    expect(tree.root.san).toBeNull();
    expect(tree.root.fen).toBe("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");

    const e4 = followPath(tree.root, ["e4"]);
    expect(e4.san).toBe("e4");
    expect(e4.uci).toBe("e2e4");
    expect(e4.ply).toBe(1);

    const bc4 = followPath(tree.root, ["e4", "e5", "Nf3", "Nc6", "Bc4"]);
    expect(bc4.san).toBe("Bc4");
    expect(bc4.ply).toBe(5);
    expect(bc4.children.map((c) => c.san)).toEqual(["Bc5", "Nf6"]);
  });

  it("rejects unknown openings and path traversal attempts", async () => {
    const dir = makeTempDir();
    mkdirSync(path.join(dir, "italian-game"));
    writeFileSync(path.join(dir, "italian-game", "main.pgn"), "1. e4 e5 *");

    const baseUrl = await startTestServer(dir);

    const missingId = await fetch(`${baseUrl}/api/openings/tree`);
    expect(missingId.status).toBe(400);

    const traversal = await fetch(`${baseUrl}/api/openings/tree?id=../outside`);
    expect(traversal.status).toBe(400);

    const notFound = await fetch(`${baseUrl}/api/openings/tree?id=unknown-opening`);
    expect(notFound.status).toBe(404);
  });

  it("serves the bundled sample Openings Directory", async () => {
    const sampleDir = path.resolve(process.cwd(), "openings");
    const baseUrl = await startTestServer(sampleDir);

    const listRes = await fetch(`${baseUrl}/api/openings`);
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as OpeningsListResponse;
    expect(listBody.openings.map((o) => o.id)).toEqual(
      expect.arrayContaining(["italian-game", "ponziani", "sicilian-defense"]),
    );

    const treeRes = await fetch(`${baseUrl}/api/openings/tree?id=italian-game`);
    expect(treeRes.status).toBe(200);
    const { tree } = (await treeRes.json()) as OpeningTreeResponse;
    expect(tree.root.children.map((c) => c.san)).toEqual(["e4"]);

    const bc4 = followPath(tree.root, ["e4", "e5", "Nf3", "Nc6", "Bc4"]);
    expect(bc4.nags).toEqual(["!"]);
    expect(bc4.comments).toHaveLength(2);
    expect(bc4.shapes).toEqual(
      expect.arrayContaining([
        { kind: "arrow", color: "green", from: "c4", to: "f7" },
        { kind: "circle", color: "red", from: "f7" },
        { kind: "arrow", color: "green", from: "e1", to: "g1" },
      ]),
    );
  });

  it("discovers nested Openings hierarchically and recursively merges PGNs for parent Openings", async () => {
    const dir = makeTempDir();
    mkdirSync(path.join(dir, "e4", "italian", "two-knights"), { recursive: true });
    mkdirSync(path.join(dir, "e4", "ruy-lopez"), { recursive: true });
    mkdirSync(path.join(dir, "e4", "empty-nested"), { recursive: true });

    writeFileSync(path.join(dir, "e4", "root-line.pgn"), "1. e4 e5 2. Nf3 Nc6 3. d4 *");
    writeFileSync(
      path.join(dir, "e4", "italian", "giuoco.pgn"),
      "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 *",
    );
    writeFileSync(
      path.join(dir, "e4", "italian", "two-knights", "fried-liver.pgn"),
      "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 *",
    );
    writeFileSync(
      path.join(dir, "e4", "ruy-lopez", "morphy.pgn"),
      "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *",
    );

    const baseUrl = await startTestServer(dir);
    const listRes = await fetch(`${baseUrl}/api/openings`);
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as OpeningsListResponse;

    expect(listBody.openings).toEqual([
      {
        id: "e4",
        name: "e4",
        pgnCount: 4,
        children: [
          {
            id: "e4/italian",
            name: "italian",
            pgnCount: 2,
            children: [
              {
                id: "e4/italian/two-knights",
                name: "two-knights",
                pgnCount: 1,
                children: [],
              },
            ],
          },
          {
            id: "e4/ruy-lopez",
            name: "ruy-lopez",
            pgnCount: 1,
            children: [],
          },
        ],
      },
    ]);

    // Selecting parent "e4" recursively merges all 4 PGNs
    const parentTreeRes = await fetch(`${baseUrl}/api/openings/tree?id=e4`);
    expect(parentTreeRes.status).toBe(200);
    const parentBody = (await parentTreeRes.json()) as OpeningTreeResponse;
    const afterNc6 = followPath(parentBody.tree.root, ["e4", "e5", "Nf3", "Nc6"]);
    expect(afterNc6.children.map((c) => c.san).sort()).toEqual(["Bb5", "Bc4", "d4"]);

    const afterBc4 = followPath(parentBody.tree.root, ["e4", "e5", "Nf3", "Nc6", "Bc4"]);
    expect(afterBc4.children.map((c) => c.san).sort()).toEqual(["Bc5", "Nf6"]);

    // Selecting nested child "e4/italian" merges only italian + two-knights
    const childTreeRes = await fetch(
      `${baseUrl}/api/openings/tree?id=${encodeURIComponent("e4/italian")}`,
    );
    expect(childTreeRes.status).toBe(200);
    const childBody = (await childTreeRes.json()) as OpeningTreeResponse;
    const childAfterNc6 = followPath(childBody.tree.root, ["e4", "e5", "Nf3", "Nc6"]);
    expect(childAfterNc6.children.map((c) => c.san)).toEqual(["Bc4"]);
    expect(
      followPath(childBody.tree.root, ["e4", "e5", "Nf3", "Nc6", "Bc4"]).children.map((c) => c.san),
    ).toEqual(["Bc5", "Nf6"]);
  });

  it("parses multi-game PGNs and arbitrarily nested RAV variations into a strict move-sequence Opening Tree", async () => {
    const dir = makeTempDir();
    mkdirSync(path.join(dir, "multi-rav"));
    writeFileSync(
      path.join(dir, "multi-rav", "study.pgn"),
      [
        '[Event "Game 1 - Nested RAV"]',
        '[Result "*"]',
        "",
        "1. e4 e5 { main reply } { [%cal Re5d4] } 2. Nf3 Nc6 (2... Nf6 $1 ; Petroff",
        "3. Nxe5 d6 (3... Nxe4 4. Qe2 Qe7)) 3. c3 Nf6 4. d4 exd4 (4... Nxe4 5. d5 Ne7 (5... Bc5)) *",
        "",
        '[Event "Game 2 - Separate Line"]',
        '[Result "1-0"]',
        "",
        "1. e4 c5! 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 1-0",
        "",
      ].join("\n"),
    );

    const baseUrl = await startTestServer(dir);
    const res = await fetch(`${baseUrl}/api/openings/tree?id=multi-rav`);
    expect(res.status).toBe(200);
    const { tree } = (await res.json()) as OpeningTreeResponse;

    // Both Game 1 (e5) and Game 2 (c5) merged under 1. e4
    const afterE4 = followPath(tree.root, ["e4"]);
    expect(afterE4.children.map((c) => c.san)).toEqual(["e5", "c5"]);

    // Nested RAV under 2. Nf3: Nc6 (main) and Nf6 (variation with nested 3... Nxe4)
    const afterNf3 = followPath(tree.root, ["e4", "e5", "Nf3"]);
    expect(afterNf3.children.map((c) => c.san)).toEqual(["Nc6", "Nf6"]);
    const afterPetroffNxe5 = followPath(tree.root, ["e4", "e5", "Nf3", "Nf6", "Nxe5"]);
    expect(afterPetroffNxe5.children.map((c) => c.san)).toEqual(["d6", "Nxe4"]);
    expect(
      followPath(tree.root, ["e4", "e5", "Nf3", "Nf6", "Nxe5", "Nxe4", "Qe2", "Qe7"]).ply,
    ).toBe(8);

    // Nested RAV under 4. d4: exd4 (main) and Nxe4 -> 5. d5 Ne7 / Bc5
    const afterD5 = followPath(tree.root, ["e4", "e5", "Nf3", "Nc6", "c3", "Nf6", "d4", "Nxe4", "d5"]);
    expect(afterD5.children.map((c) => c.san)).toEqual(["Ne7", "Bc5"]);

    // Game 2 continuation
    expect(followPath(tree.root, ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6"]).ply).toBe(8);
  });

  it("keeps transpositions as separate branches in the Opening Tree", async () => {
    const dir = makeTempDir();
    mkdirSync(path.join(dir, "transpositions"));
    writeFileSync(
      path.join(dir, "transpositions", "orders.pgn"),
      [
        '[Event "Order A"]',
        "1. e4 e5 2. Nf3 Nf6 3. Bc4 Nc6 *",
        "",
        '[Event "Order B"]',
        "1. e4 e5 2. Bc4 Nf6 3. Nf3 d6 *",
      ].join("\n"),
    );

    const baseUrl = await startTestServer(dir);
    const res = await fetch(`${baseUrl}/api/openings/tree?id=transpositions`);
    expect(res.status).toBe(200);
    const { tree } = (await res.json()) as OpeningTreeResponse;

    const branchA = followPath(tree.root, ["e4", "e5", "Nf3", "Nf6", "Bc4"]);
    const branchB = followPath(tree.root, ["e4", "e5", "Bc4", "Nf6", "Nf3"]);

    expect(branchA.fen).toBe(branchB.fen);
    expect(branchA.id).not.toBe(branchB.id);
    expect(branchA.children.map((c) => c.san)).toEqual(["Nc6"]);
    expect(branchB.children.map((c) => c.san)).toEqual(["d6"]);
  });

  it("ingests the real Lichess Ponziani study PGNs with deeply nested RAVs and annotations", async () => {
    const sampleDir = path.resolve(process.cwd(), "openings");
    const baseUrl = await startTestServer(sampleDir);

    const res = await fetch(`${baseUrl}/api/openings/tree?id=ponziani`);
    expect(res.status).toBe(200);
    const { tree, warnings } = (await res.json()) as OpeningTreeResponse;
    expect(warnings).toEqual([]);

    // Sibling RAVs at 3... from variations-overview.pgn
    const afterC3 = followPath(tree.root, ["e4", "e5", "Nf3", "Nc6", "c3"]);
    expect(afterC3.children.map((c) => c.san)).toEqual(
      expect.arrayContaining(["Nf6", "f5", "Be7", "d6", "Nge7", "g6", "Bc5", "Qe7", "a6", "d5"]),
    );

    // Deeply nested RAV from janischminckwitz.pgn: 5... Ne4 6. cxd4 Bb4+ 7. Nbd2 Bxd2+ 8. Bxd2 Nxd2 9. Qxd2 O-O 10. Bb5
    const deepNode = followPath(tree.root, [
      "e4",
      "e5",
      "Nf3",
      "Nc6",
      "c3",
      "Nf6",
      "d4",
      "exd4",
      "e5",
      "Ne4",
      "cxd4",
      "Bb4+",
      "Nbd2",
      "Bxd2+",
      "Bxd2",
      "Nxd2",
      "Qxd2",
      "O-O",
      "Bb5",
    ]);
    expect(deepNode.san).toBe("Bb5");
    expect(deepNode.ply).toBe(19);
  });

  it("skips malformed files, illegal-move games, and non-standard FEN games with structured warnings", async () => {
    const dir = makeTempDir();
    mkdirSync(path.join(dir, "mixed", "sub"), { recursive: true });

    // Valid single-game PGN
    writeFileSync(path.join(dir, "mixed", "a-valid.pgn"), "1. e4 e5 2. Nf3 Nc6 *");

    // Malformed PGN (unclosed comment)
    writeFileSync(
      path.join(dir, "mixed", "b-malformed.pgn"),
      "1. d4 d5 { unclosed comment",
    );

    // Multi-game PGN with 1 valid, 1 illegal move, 1 custom FEN, 1 valid
    writeFileSync(
      path.join(dir, "mixed", "sub", "c-multi.pgn"),
      [
        '[Event "Valid 1"]',
        "1. e4 c5 2. Nf3 d6 *",
        "",
        '[Event "Illegal Move"]',
        "1. c4 e5 2. Ke5 *",
        "",
        '[Event "Custom FEN"]',
        '[SetUp "1"]',
        '[FEN "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"]',
        "1... c5 2. Nf3 *",
        "",
        '[Event "Valid 2"]',
        "1. e4 e6 2. d4 d5 *",
      ].join("\n"),
    );

    const baseUrl = await startTestServer(dir);
    const res = await fetch(`${baseUrl}/api/openings/tree?id=mixed`);
    expect(res.status).toBe(200);

    const { tree, warnings } = (await res.json()) as OpeningTreeResponse;

    // Valid games were ingested; broken game's "1. c4" did NOT pollute the tree
    expect(tree.root.children.map((c) => c.san)).toEqual(["e4"]);
    const afterE4 = followPath(tree.root, ["e4"]);
    expect(afterE4.children.map((c) => c.san)).toEqual(["e5", "c5", "e6"]);

    expect(warnings).toHaveLength(3);
    expect(warnings[0]).toMatchObject({
      file: "b-malformed.pgn",
      reason: expect.stringMatching(/unclosed/i),
    });
    expect(warnings[1]).toMatchObject({
      file: "sub/c-multi.pgn",
      gameIndex: 2,
      reason: expect.stringMatching(/Ke5/i),
    });
    expect(warnings[2]).toMatchObject({
      file: "sub/c-multi.pgn",
      gameIndex: 3,
      reason: expect.stringMatching(/FEN/i),
    });
  });

  it("rejects nested path traversal attempts and symlinks escaping the Openings Directory", async () => {
    const dir = makeTempDir();
    const outsideDir = makeTempDir();
    mkdirSync(path.join(dir, "italian-game"));
    writeFileSync(path.join(dir, "italian-game", "main.pgn"), "1. e4 e5 *");
    writeFileSync(path.join(outsideDir, "secret.pgn"), "1. d4 d5 *");
    symlinkSync(outsideDir, path.join(dir, "escaped-link"));

    const baseUrl = await startTestServer(dir);

    for (const badId of [
      "../outside",
      "italian-game/../../outside",
      "/etc",
      "italian-game\\..\\outside",
      "escaped-link",
    ]) {
      const res = await fetch(`${baseUrl}/api/openings/tree?id=${encodeURIComponent(badId)}`);
      expect(res.status, `expected 400 for id=${badId}`).toBe(400);
    }
  });

  it("reloads new Openings, edited PGNs, and warnings from disk without restarting the server", async () => {
    const dir = makeTempDir();
    mkdirSync(path.join(dir, "italian-game"));
    writeFileSync(path.join(dir, "italian-game", "main.pgn"), "1. e4 e5 2. Nf3 Nc6 *");

    const baseUrl = await startTestServer(dir);

    const initialList = (await (await fetch(`${baseUrl}/api/openings`)).json()) as OpeningsListResponse;
    expect(initialList.openings.map((o) => o.id)).toEqual(["italian-game"]);

    const initialTree = (await (
      await fetch(`${baseUrl}/api/openings/tree?id=italian-game`)
    ).json()) as OpeningTreeResponse;
    expect(followPath(initialTree.tree.root, ["e4", "e5", "Nf3", "Nc6"]).children).toEqual([]);
    expect(initialTree.warnings).toEqual([]);

    // Mutate disk while server is running
    writeFileSync(
      path.join(dir, "italian-game", "main.pgn"),
      "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 *",
    );
    writeFileSync(path.join(dir, "italian-game", "broken.pgn"), "1. e4 Ke8 *");
    mkdirSync(path.join(dir, "french-defense"));
    writeFileSync(path.join(dir, "french-defense", "advance.pgn"), "1. e4 e6 2. d4 d5 3. e5 *");

    const reloadedList = (await (await fetch(`${baseUrl}/api/openings`)).json()) as OpeningsListResponse;
    expect(reloadedList.openings.map((o) => o.id)).toEqual(["french-defense", "italian-game"]);

    const reloadedTree = (await (
      await fetch(`${baseUrl}/api/openings/tree?id=italian-game`)
    ).json()) as OpeningTreeResponse;
    expect(
      followPath(reloadedTree.tree.root, ["e4", "e5", "Nf3", "Nc6"]).children.map((c) => c.san),
    ).toEqual(["Bc4"]);
    expect(reloadedTree.warnings).toHaveLength(1);
    expect(reloadedTree.warnings[0]?.file).toBe("broken.pgn");
  });

  it("handles adjacent NAG/result tokens and isolates unclosed RAVs per game in multi-game PGNs", async () => {
    const dir = makeTempDir();
    mkdirSync(path.join(dir, "edge-cases"));
    writeFileSync(
      path.join(dir, "edge-cases", "multi.pgn"),
      [
        '[Event "Unclosed RAV"]',
        "1. d4 d5 (1... Nf6 2. c4 *",
        "",
        '[Event "Compact Tokens"]',
        "1. e4$1 e5*",
      ].join("\n"),
    );

    const baseUrl = await startTestServer(dir);
    const res = await fetch(`${baseUrl}/api/openings/tree?id=edge-cases`);
    expect(res.status).toBe(200);
    const { tree, warnings } = (await res.json()) as OpeningTreeResponse;

    expect(followPath(tree.root, ["e4", "e5"]).ply).toBe(2);
    expect(tree.root.children.map((c) => c.san)).toEqual(["e4"]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({
      file: "multi.pgn",
      gameIndex: 1,
      reason: expect.stringMatching(/unclosed/i),
    });
  });

  it("collects and deduplicates move comments across multiple PGN files with source filename attribution", async () => {
    const dir = makeTempDir();
    mkdirSync(path.join(dir, "italian", "sub"), { recursive: true });
    writeFileSync(
      path.join(dir, "italian", "a-giuoco.pgn"),
      [
        '[Event "Giuoco Piano"]',
        "1. e4 { Best by test. } e5 2. Nf3 Nc6 3. Bc4 { Targets the f7 square. } Bc5 *",
      ].join("\n"),
    );
    writeFileSync(
      path.join(dir, "italian", "sub", "b-two-knights.pgn"),
      [
        '[Event "Two Knights"]',
        "1. e4 {   Best by test.   } e5 2. Nf3 Nc6 3. Bc4 { Develops rapidly before castling. } Nf6 *",
      ].join("\n"),
    );

    const baseUrl = await startTestServer(dir);
    const res = await fetch(`${baseUrl}/api/openings/tree?id=italian`);
    expect(res.status).toBe(200);
    const { tree } = (await res.json()) as OpeningTreeResponse;

    // Identical comment across two files is deduplicated and tracks both sources
    const afterE4 = followPath(tree.root, ["e4"]);
    expect(afterE4.comments).toEqual([
      {
        text: "Best by test.",
        sources: ["a-giuoco.pgn", "sub/b-two-knights.pgn"],
      },
    ]);

    // Distinct comments on the same shared node are both preserved with their respective source filenames
    const afterBc4 = followPath(tree.root, ["e4", "e5", "Nf3", "Nc6", "Bc4"]);
    expect(afterBc4.comments).toEqual([
      {
        text: "Targets the f7 square.",
        sources: ["a-giuoco.pgn"],
      },
      {
        text: "Develops rapidly before castling.",
        sources: ["sub/b-two-knights.pgn"],
      },
    ]);

    // Moves without comments have an empty comments array
    const afterE5 = followPath(tree.root, ["e4", "e5"]);
    expect(afterE5.comments).toEqual([]);
  });

  it("extracts [%cal] arrows and [%csl] square highlights and strips them from visible comment text", async () => {
    const dir = makeTempDir();
    mkdirSync(path.join(dir, "shapes"));
    writeFileSync(
      path.join(dir, "shapes", "a-arrows.pgn"),
      [
        '[Event "Shapes Test"]',
        "1. e4 { Control the center [%cal Ge2e4,Rd2d4] [%csl Ye4,Bd5] } e5 { [%cal Ge5d4] } 2. Nf3 { [%csl Re4,Rf6][%cal Gf3e5,Bf1c4] } *",
      ].join("\n"),
    );
    writeFileSync(
      path.join(dir, "shapes", "b-extra.pgn"),
      [
        '[Event "Duplicate Shape"]',
        "1. e4 { [%cal Ge2e4,Gf1c4] } *",
      ].join("\n"),
    );

    const baseUrl = await startTestServer(dir);
    const res = await fetch(`${baseUrl}/api/openings/tree?id=shapes`);
    expect(res.status).toBe(200);
    const { tree } = (await res.json()) as OpeningTreeResponse;

    const afterE4 = followPath(tree.root, ["e4"]);
    expect(afterE4.comments).toEqual([
      { text: "Control the center", sources: ["a-arrows.pgn"] },
    ]);
    expect(afterE4.shapes).toEqual([
      { kind: "arrow", color: "green", from: "e2", to: "e4" },
      { kind: "arrow", color: "red", from: "d2", to: "d4" },
      { kind: "circle", color: "yellow", from: "e4" },
      { kind: "circle", color: "blue", from: "d5" },
      { kind: "arrow", color: "green", from: "f1", to: "c4" },
    ]);

    // Directive-only comments should produce shapes without empty comment text entries
    const afterE5 = followPath(tree.root, ["e4", "e5"]);
    expect(afterE5.comments).toEqual([]);
    expect(afterE5.shapes).toEqual([
      { kind: "arrow", color: "green", from: "e5", to: "d4" },
    ]);

    const afterNf3 = followPath(tree.root, ["e4", "e5", "Nf3"]);
    expect(afterNf3.comments).toEqual([]);
    expect(afterNf3.shapes).toEqual([
      { kind: "circle", color: "red", from: "e4" },
      { kind: "circle", color: "red", from: "f6" },
      { kind: "arrow", color: "green", from: "f3", to: "e5" },
      { kind: "arrow", color: "blue", from: "f1", to: "c4" },
    ]);
  });

  it("maps standard PGN NAG codes ($1-$6) and inline move glyphs (!, ?, !!, ??, !?, ?!) onto nodes", async () => {
    const dir = makeTempDir();
    mkdirSync(path.join(dir, "nags"));
    writeFileSync(
      path.join(dir, "nags", "a-numeric.pgn"),
      "1. e4 $1 e5 $2 2. Nf3 $3 Nc6 $4 3. Bc4 $5 Bc5 $6 4. c3 $14 Nf6 *",
    );
    writeFileSync(
      path.join(dir, "nags", "b-inline.pgn"),
      "1. e4! e5? 2. Nf3!! Nc6?? 3. Bc4!? Bc5?! 4. d3 *",
    );

    const baseUrl = await startTestServer(dir);
    const res = await fetch(`${baseUrl}/api/openings/tree?id=nags`);
    expect(res.status).toBe(200);
    const { tree } = (await res.json()) as OpeningTreeResponse;

    expect(followPath(tree.root, ["e4"]).nags).toEqual(["!"]);
    expect(followPath(tree.root, ["e4", "e5"]).nags).toEqual(["?"]);
    expect(followPath(tree.root, ["e4", "e5", "Nf3"]).nags).toEqual(["!!"]);
    expect(followPath(tree.root, ["e4", "e5", "Nf3", "Nc6"]).nags).toEqual(["??"]);
    expect(followPath(tree.root, ["e4", "e5", "Nf3", "Nc6", "Bc4"]).nags).toEqual(["!?"]);
    expect(followPath(tree.root, ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5"]).nags).toEqual(["?!"]);
    // Unsupported positional NAG ($14) is ignored
    expect(followPath(tree.root, ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "c3"]).nags).toEqual([]);
    expect(followPath(tree.root, ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "d3"]).nags).toEqual([]);
  });

  it("ignores file-level comments before tag headers and between games without shifting gameIndex", async () => {
    const dir = makeTempDir();
    mkdirSync(path.join(dir, "leading-comments"));
    writeFileSync(
      path.join(dir, "leading-comments", "multi.pgn"),
      [
        "; Exported repertoire file",
        "{ File header note }",
        '[Event "Game 1"]',
        "1. e4 e5 *",
        "",
        "{ Comment between games }",
        '[Event "Game 2 - Illegal"]',
        "1. d4 Ke8 *",
      ].join("\n"),
    );

    const baseUrl = await startTestServer(dir);
    const res = await fetch(`${baseUrl}/api/openings/tree?id=leading-comments`);
    expect(res.status).toBe(200);
    const { tree, warnings } = (await res.json()) as OpeningTreeResponse;

    expect(tree.root.comments).toEqual([]);
    expect(followPath(tree.root, ["e4", "e5"]).ply).toBe(2);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({
      file: "multi.pgn",
      gameIndex: 2,
      reason: expect.stringMatching(/Ke8/i),
    });
  });
});
