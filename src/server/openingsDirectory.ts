import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { Chess } from "chess.js";
import type { OpeningSummary, OpeningTree, OpeningTreeNode } from "../shared/types.js";

export class InvalidOpeningIdError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidOpeningIdError";
  }
}

export class OpeningNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OpeningNotFoundError";
  }
}

export function validateOpeningsDirectory(openingsDir: string): string {
  const resolved = path.resolve(openingsDir);
  if (!existsSync(resolved)) {
    throw new Error(`Openings Directory does not exist: ${resolved}`);
  }
  const stat = statSync(resolved);
  if (!stat.isDirectory()) {
    throw new Error(`Openings Directory path is not a directory: ${resolved}`);
  }
  return resolved;
}

function listDirectPgnFiles(folderPath: string): string[] {
  return readdirSync(folderPath, { withFileTypes: true })
    .filter((file) => file.isFile() && file.name.toLowerCase().endsWith(".pgn"))
    .map((file) => file.name)
    .sort((a, b) => a.localeCompare(b));
}

export function listOpenings(openingsDir: string): OpeningSummary[] {
  const entries = readdirSync(openingsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  const openings: OpeningSummary[] = [];
  for (const entry of entries) {
    const folderPath = path.join(openingsDir, entry.name);
    const pgnFiles = listDirectPgnFiles(folderPath);
    if (pgnFiles.length > 0) {
      openings.push({
        id: entry.name,
        name: entry.name,
        pgnCount: pgnFiles.length,
      });
    }
  }
  return openings;
}

function resolveOpeningFolder(openingsDir: string, openingId: string): string {
  if (
    !openingId ||
    openingId.includes("\0") ||
    openingId.includes("\\") ||
    path.isAbsolute(openingId)
  ) {
    throw new InvalidOpeningIdError(`Invalid Opening identifier: ${openingId}`);
  }

  const resolvedBase = path.resolve(openingsDir);
  const resolvedTarget = path.resolve(resolvedBase, openingId);
  const relative = path.relative(resolvedBase, resolvedTarget);
  if (relative === "" || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new InvalidOpeningIdError(`Opening identifier escapes Openings Directory: ${openingId}`);
  }

  if (!existsSync(resolvedTarget) || !statSync(resolvedTarget).isDirectory()) {
    throw new OpeningNotFoundError(`Opening not found: ${openingId}`);
  }

  return resolvedTarget;
}

export function loadOpeningTree(openingsDir: string, openingId: string): OpeningTree {
  const folderPath = resolveOpeningFolder(openingsDir, openingId);
  const pgnFiles = listDirectPgnFiles(folderPath);

  const initialChess = new Chess();
  const root: OpeningTreeNode = {
    id: "root",
    san: null,
    uci: null,
    fen: initialChess.fen(),
    ply: 0,
    children: [],
  };

  for (const fileName of pgnFiles) {
    const pgnContent = readFileSync(path.join(folderPath, fileName), "utf8");
    const game = new Chess();
    game.loadPgn(pgnContent);
    const moves = game.history({ verbose: true });

    let current = root;
    const pathSegments: string[] = [];

    for (const move of moves) {
      const uci = `${move.from}${move.to}${move.promotion ?? ""}`;
      pathSegments.push(move.san);
      let child = current.children.find((candidate) => candidate.san === move.san);
      if (!child) {
        child = {
          id: pathSegments.join("/"),
          san: move.san,
          uci,
          fen: move.after,
          ply: current.ply + 1,
          children: [],
        };
        current.children.push(child);
      }
      current = child;
    }
  }

  return {
    openingId,
    openingName: openingId,
    root,
  };
}
