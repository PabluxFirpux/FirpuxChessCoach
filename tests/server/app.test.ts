import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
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
      { id: "italian-game", name: "italian-game", pgnCount: 2 },
      { id: "sicilian-defense", name: "sicilian-defense", pgnCount: 1 },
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
    expect(listBody.openings.map((o) => o.id)).toEqual(["italian-game", "sicilian-defense"]);

    const treeRes = await fetch(`${baseUrl}/api/openings/tree?id=italian-game`);
    expect(treeRes.status).toBe(200);
    const { tree } = (await treeRes.json()) as OpeningTreeResponse;
    expect(tree.root.children.map((c) => c.san)).toEqual(["e4"]);
  });
});
