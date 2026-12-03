import { Chess } from "chess.js";
import type { OpeningTreeNode } from "../shared/types.js";

export const STANDARD_STARTING_FEN =
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export interface ParsedGameWarning {
  gameIndex?: number;
  reason: string;
}

export interface ParsedMoveNode {
  san: string;
  uci: string;
  fen: string;
  children: ParsedMoveNode[];
}

export interface ParsedPgnResult {
  trees: ParsedMoveNode[];
  warnings: ParsedGameWarning[];
}

type Token =
  | { type: "TAG"; key: string; value: string }
  | { type: "RAV_START" }
  | { type: "RAV_END" }
  | { type: "RESULT"; value: string }
  | { type: "MOVE_NUMBER"; value: string }
  | { type: "NAG"; value: string }
  | { type: "SYMBOL"; value: string };

class PgnSyntaxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PgnSyntaxError";
  }
}

function normalizeFen(fen: string): string {
  return fen.trim().replace(/\s+/g, " ");
}

function tokenizePgn(rawInput: string): Token[] {
  const input = rawInput.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const tokens: Token[] = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    const ch = input[i]!;

    // Whitespace
    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\f") {
      i += 1;
      continue;
    }

    // Escape line starting with % at beginning of line
    if (ch === "%" && (i === 0 || input[i - 1] === "\n")) {
      while (i < len && input[i] !== "\n") {
        i += 1;
      }
      continue;
    }

    // Rest-of-line comment
    if (ch === ";") {
      while (i < len && input[i] !== "\n") {
        i += 1;
      }
      continue;
    }

    // Brace comment { ... }
    if (ch === "{") {
      i += 1;
      const closeIdx = input.indexOf("}", i);
      if (closeIdx === -1) {
        throw new PgnSyntaxError("Malformed PGN: unclosed '{' comment");
      }
      i = closeIdx + 1;
      continue;
    }

    if (ch === "}") {
      throw new PgnSyntaxError("Malformed PGN: unexpected '}' outside comment");
    }

    // Tag pair [Key "Value"]
    if (ch === "[") {
      i += 1;
      while (i < len && (input[i] === " " || input[i] === "\t")) i += 1;

      const keyStart = i;
      while (i < len && /[A-Za-z0-9_-]/.test(input[i]!)) i += 1;
      const key = input.slice(keyStart, i);
      if (!key) {
        throw new PgnSyntaxError("Malformed PGN: missing tag name inside '[...]'");
      }

      while (i < len && (input[i] === " " || input[i] === "\t")) i += 1;
      if (input[i] !== '"') {
        throw new PgnSyntaxError(`Malformed PGN: expected quoted value for tag [${key}]`);
      }
      i += 1; // skip opening quote

      let value = "";
      let closedQuote = false;
      while (i < len) {
        const c = input[i]!;
        if (c === "\\" && i + 1 < len) {
          value += input[i + 1]!;
          i += 2;
          continue;
        }
        if (c === '"') {
          closedQuote = true;
          i += 1;
          break;
        }
        if (c === "\n") {
          throw new PgnSyntaxError(`Malformed PGN: unclosed string in tag [${key}]`);
        }
        value += c;
        i += 1;
      }
      if (!closedQuote) {
        throw new PgnSyntaxError(`Malformed PGN: unclosed string in tag [${key}]`);
      }

      while (i < len && (input[i] === " " || input[i] === "\t")) i += 1;
      if (input[i] !== "]") {
        throw new PgnSyntaxError(`Malformed PGN: expected ']' after tag [${key}]`);
      }
      i += 1;

      tokens.push({ type: "TAG", key, value });
      continue;
    }

    if (ch === "(") {
      tokens.push({ type: "RAV_START" });
      i += 1;
      continue;
    }

    if (ch === ")") {
      tokens.push({ type: "RAV_END" });
      i += 1;
      continue;
    }

    if (ch === "*") {
      tokens.push({ type: "RESULT", value: "*" });
      i += 1;
      continue;
    }

    // NAG ($1, $2, ...)
    if (ch === "$") {
      const start = i;
      i += 1;
      while (i < len && /[0-9]/.test(input[i]!)) i += 1;
      if (i === start + 1) {
        throw new PgnSyntaxError("Malformed PGN: invalid NAG token '$'");
      }
      tokens.push({ type: "NAG", value: input.slice(start, i) });
      continue;
    }

    // Check game result tokens before move numbers/symbols
    if (input.startsWith("1/2-1/2", i) && isTokenBoundary(input[i + 7])) {
      tokens.push({ type: "RESULT", value: "1/2-1/2" });
      i += 7;
      continue;
    }
    if (input.startsWith("1-0", i) && isTokenBoundary(input[i + 3])) {
      tokens.push({ type: "RESULT", value: "1-0" });
      i += 3;
      continue;
    }
    if (input.startsWith("0-1", i) && isTokenBoundary(input[i + 3])) {
      tokens.push({ type: "RESULT", value: "0-1" });
      i += 3;
      continue;
    }

    // Move numbers: e.g. 1. or 1... or 12.e4 (stop right after dots)
    if (/[0-9]/.test(ch)) {
      const start = i;
      let j = i;
      while (j < len && /[0-9]/.test(input[j]!)) j += 1;
      if (j < len && input[j] === ".") {
        while (j < len && input[j] === ".") j += 1;
        tokens.push({ type: "MOVE_NUMBER", value: input.slice(start, j) });
        i = j;
        continue;
      }
    }

    // Ellipsis alone (e.g. "...")
    if (ch === ".") {
      const start = i;
      while (i < len && input[i] === ".") i += 1;
      tokens.push({ type: "MOVE_NUMBER", value: input.slice(start, i) });
      continue;
    }

    // Symbol (SAN move or unexpected token)
    const start = i;
    while (
      i < len &&
      !/[\s(){};\[\]]/.test(input[i]!)
    ) {
      i += 1;
    }
    const symbol = input.slice(start, i);
    if (!symbol) {
      throw new PgnSyntaxError(`Malformed PGN: unexpected character '${ch}'`);
    }
    tokens.push({ type: "SYMBOL", value: symbol });
  }

  return tokens;
}

function isTokenBoundary(ch: string | undefined): boolean {
  return ch === undefined || /[\s(){};\[\]]/.test(ch);
}

interface RawGame {
  headers: Record<string, string>;
  movetext: Token[];
}

function splitIntoGames(tokens: Token[]): RawGame[] {
  const games: RawGame[] = [];
  let currentHeaders: Record<string, string> = {};
  let currentMovetext: Token[] = [];
  let hasContent = false;
  let parenDepth = 0;

  function flushGame() {
    if (!hasContent) return;
    games.push({ headers: currentHeaders, movetext: currentMovetext });
    currentHeaders = {};
    currentMovetext = [];
    hasContent = false;
  }

  for (const token of tokens) {
    if (token.type === "TAG") {
      if (parenDepth === 0 && currentMovetext.length > 0) {
        flushGame();
      }
      currentHeaders[token.key.toLowerCase()] = token.value;
      hasContent = true;
      continue;
    }

    if (token.type === "RAV_START") {
      parenDepth += 1;
      currentMovetext.push(token);
      hasContent = true;
      continue;
    }

    if (token.type === "RAV_END") {
      parenDepth = Math.max(0, parenDepth - 1);
      currentMovetext.push(token);
      hasContent = true;
      continue;
    }

    if (token.type === "RESULT" && parenDepth === 0) {
      hasContent = true;
      flushGame();
      continue;
    }

    currentMovetext.push(token);
    hasContent = true;
  }

  flushGame();
  return games;
}

function cleanSan(rawSan: string): string {
  // Strip trailing annotation glyphs (!, ?, !!, ??, !?, ?!)
  const stripped = rawSan.replace(/[!?]+$/, "");
  if (stripped === "0-0") return "O-O";
  if (stripped === "0-0-0") return "O-O-O";
  if (stripped === "0-0+") return "O-O+";
  if (stripped === "0-0-0+") return "O-O-O+";
  if (stripped === "0-0#") return "O-O#";
  if (stripped === "0-0-0#") return "O-O-O#";
  return stripped;
}

function findOrCreateParsedChild(
  parent: ParsedMoveNode,
  san: string,
  uci: string,
  fen: string,
): ParsedMoveNode {
  const existing = parent.children.find((child) => child.san === san);
  if (existing) return existing;
  const created: ParsedMoveNode = { san, uci, fen, children: [] };
  parent.children.push(created);
  return created;
}

function parseMovetext(tokens: Token[]): ParsedMoveNode {
  const root: ParsedMoveNode = {
    san: "",
    uci: "",
    fen: STANDARD_STARTING_FEN,
    children: [],
  };

  let cursor = 0;

  function parseLine(startNode: ParsedMoveNode, insideRav: boolean): void {
    const chess = new Chess(startNode.fen);
    let currentNode = startNode;
    let previousNode: ParsedMoveNode | null = null;

    while (cursor < tokens.length) {
      const token = tokens[cursor]!;

      if (token.type === "MOVE_NUMBER" || token.type === "NAG" || token.type === "RESULT") {
        cursor += 1;
        continue;
      }

      if (token.type === "RAV_START") {
        if (!previousNode) {
          throw new PgnSyntaxError("Malformed PGN: variation '(' without a preceding move");
        }
        cursor += 1;
        parseLine(previousNode, true);
        continue;
      }

      if (token.type === "RAV_END") {
        if (!insideRav) {
          throw new PgnSyntaxError("Malformed PGN: unexpected ')' without matching '('");
        }
        cursor += 1;
        return;
      }

      if (token.type === "SYMBOL") {
        const san = cleanSan(token.value);
        let moveResult;
        try {
          moveResult = chess.move(san);
        } catch {
          throw new PgnSyntaxError(`Illegal or invalid move '${token.value}'`);
        }
        if (!moveResult) {
          throw new PgnSyntaxError(`Illegal or invalid move '${token.value}'`);
        }

        const uci = `${moveResult.from}${moveResult.to}${moveResult.promotion ?? ""}`;
        previousNode = currentNode;
        currentNode = findOrCreateParsedChild(
          currentNode,
          moveResult.san,
          uci,
          moveResult.after,
        );
        cursor += 1;
        continue;
      }

      cursor += 1;
    }

    if (insideRav) {
      throw new PgnSyntaxError("Malformed PGN: unclosed '(' variation");
    }
  }

  parseLine(root, false);
  return root;
}

export function parsePgnFile(pgnContent: string): ParsedPgnResult {
  if (!pgnContent.trim()) {
    return {
      trees: [],
      warnings: [{ reason: "Empty PGN file" }],
    };
  }

  let tokens: Token[];
  try {
    tokens = tokenizePgn(pgnContent);
  } catch (error) {
    return {
      trees: [],
      warnings: [
        {
          reason: error instanceof Error ? error.message : "Malformed PGN syntax",
        },
      ],
    };
  }

  const rawGames = splitIntoGames(tokens);
  if (rawGames.length === 0) {
    return {
      trees: [],
      warnings: [{ reason: "No games found in PGN file" }],
    };
  }

  const trees: ParsedMoveNode[] = [];
  const warnings: ParsedGameWarning[] = [];

  for (let index = 0; index < rawGames.length; index += 1) {
    const game = rawGames[index]!;
    const gameNumber = index + 1;

    const fenHeader = game.headers["fen"];
    if (fenHeader !== undefined && normalizeFen(fenHeader) !== STANDARD_STARTING_FEN) {
      warnings.push({
        gameIndex: rawGames.length > 1 ? gameNumber : undefined,
        reason: `Non-standard starting [FEN] is not supported (${fenHeader})`,
      });
      continue;
    }

    try {
      const parsedTree = parseMovetext(game.movetext);
      trees.push(parsedTree);
    } catch (error) {
      warnings.push({
        gameIndex: rawGames.length > 1 ? gameNumber : undefined,
        reason: error instanceof Error ? error.message : "Failed to parse game",
      });
    }
  }

  return { trees, warnings };
}

export function mergeParsedTreeIntoOpeningTree(
  targetParent: OpeningTreeNode,
  parsedParent: ParsedMoveNode,
  pathPrefix: string[] = [],
): void {
  for (const parsedChild of parsedParent.children) {
    const nextPath = [...pathPrefix, parsedChild.san];
    let targetChild = targetParent.children.find((candidate) => candidate.san === parsedChild.san);
    if (!targetChild) {
      targetChild = {
        id: nextPath.join("/"),
        san: parsedChild.san,
        uci: parsedChild.uci,
        fen: parsedChild.fen,
        ply: targetParent.ply + 1,
        children: [],
      };
      targetParent.children.push(targetChild);
    }
    mergeParsedTreeIntoOpeningTree(targetChild, parsedChild, nextPath);
  }
}
