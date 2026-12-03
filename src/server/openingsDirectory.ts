import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import type {
  IngestionWarning,
  OpeningSummary,
  OpeningTree,
  OpeningTreeNode,
} from "../shared/types.js";
import {
  mergeParsedTreeIntoOpeningTree,
  parsePgnFile,
  STANDARD_STARTING_FEN,
} from "./pgnParser.js";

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

function readSortedEntries(folderPath: string) {
  return readdirSync(folderPath, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
}

function isPgnFile(entry: { isFile(): boolean; name: string }): boolean {
  return entry.isFile() && entry.name.toLowerCase().endsWith(".pgn");
}

function listPgnFilesRecursive(folderPath: string, relativePrefix = ""): string[] {
  const files: string[] = [];
  for (const entry of readSortedEntries(folderPath)) {
    const relPath = relativePrefix ? `${relativePrefix}/${entry.name}` : entry.name;
    const fullPath = path.join(folderPath, entry.name);
    if (isPgnFile(entry)) {
      files.push(relPath);
    } else if (entry.isDirectory()) {
      files.push(...listPgnFilesRecursive(fullPath, relPath));
    }
  }
  return files;
}

function scanOpeningFolder(folderPath: string, relativeId: string, name: string): OpeningSummary | null {
  let directPgnCount = 0;
  const children: OpeningSummary[] = [];

  for (const entry of readSortedEntries(folderPath)) {
    if (isPgnFile(entry)) {
      directPgnCount += 1;
    } else if (entry.isDirectory()) {
      const childId = `${relativeId}/${entry.name}`;
      const childSummary = scanOpeningFolder(
        path.join(folderPath, entry.name),
        childId,
        entry.name,
      );
      if (childSummary) {
        children.push(childSummary);
      }
    }
  }

  const totalPgnCount =
    directPgnCount + children.reduce((sum, child) => sum + child.pgnCount, 0);
  if (totalPgnCount === 0) {
    return null;
  }

  return {
    id: relativeId,
    name,
    pgnCount: totalPgnCount,
    children,
  };
}

export function listOpenings(openingsDir: string): OpeningSummary[] {
  const entries = readdirSync(openingsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  const openings: OpeningSummary[] = [];
  for (const entry of entries) {
    const summary = scanOpeningFolder(
      path.join(openingsDir, entry.name),
      entry.name,
      entry.name,
    );
    if (summary) {
      openings.push(summary);
    }
  }
  return openings;
}

function assertInsideDirectory(baseDir: string, targetPath: string, openingId: string): void {
  const relative = path.relative(baseDir, targetPath);
  if (
    relative === "" ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw new InvalidOpeningIdError(`Opening identifier escapes Openings Directory: ${openingId}`);
  }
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
  assertInsideDirectory(resolvedBase, resolvedTarget, openingId);

  if (!existsSync(resolvedTarget) || !statSync(resolvedTarget).isDirectory()) {
    throw new OpeningNotFoundError(`Opening not found: ${openingId}`);
  }

  const realBase = realpathSync(resolvedBase);
  const realTarget = realpathSync(resolvedTarget);
  assertInsideDirectory(realBase, realTarget, openingId);

  return realTarget;
}

export interface LoadedOpeningTree {
  tree: OpeningTree;
  warnings: IngestionWarning[];
}

export function loadOpeningTree(openingsDir: string, openingId: string): LoadedOpeningTree {
  const folderPath = resolveOpeningFolder(openingsDir, openingId);
  const pgnFiles = listPgnFilesRecursive(folderPath);

  const root: OpeningTreeNode = {
    id: "root",
    san: null,
    uci: null,
    fen: STANDARD_STARTING_FEN,
    ply: 0,
    nags: [],
    comments: [],
    shapes: [],
    children: [],
  };
  const warnings: IngestionWarning[] = [];

  for (const fileName of pgnFiles) {
    let pgnContent: string;
    try {
      pgnContent = readFileSync(path.join(folderPath, fileName), "utf8");
    } catch (error) {
      warnings.push({
        file: fileName,
        reason: error instanceof Error ? `Could not read file: ${error.message}` : "Could not read file",
      });
      continue;
    }

    const { trees, warnings: fileWarnings } = parsePgnFile(pgnContent);
    for (const warning of fileWarnings) {
      warnings.push({
        file: fileName,
        ...(warning.gameIndex !== undefined ? { gameIndex: warning.gameIndex } : {}),
        reason: warning.reason,
      });
    }
    for (const parsedTree of trees) {
      mergeParsedTreeIntoOpeningTree(root, parsedTree, fileName);
    }
  }

  return {
    tree: {
      openingId,
      openingName: openingId,
      root,
    },
    warnings,
  };
}
