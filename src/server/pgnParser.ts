import { Chess } from "chess.js";
import type {
  BoardShape,
  BoardShapeColor,
  NagSymbol,
  OpeningTreeNode,
} from "../shared/types.js";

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
  nags: NagSymbol[];
  comments: string[];
  shapes: BoardShape[];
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
  | { type: "COMMENT"; value: string }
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

  function skipHorizontalWhitespace(): void {
    while (i < len && (input[i] === " " || input[i] === "\t")) {
      i += 1;
    }
  }

  const RESULT_TOKENS = ["1/2-1/2", "1-0", "0-1"] as const;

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
      i += 1;
      const start = i;
      while (i < len && input[i] !== "\n") {
        i += 1;
      }
      tokens.push({ type: "COMMENT", value: input.slice(start, i) });
      continue;
    }

    // Brace comment { ... }
    if (ch === "{") {
      i += 1;
      const closeIdx = input.indexOf("}", i);
      if (closeIdx === -1) {
        throw new PgnSyntaxError("Malformed PGN: unclosed '{' comment");
      }
      tokens.push({ type: "COMMENT", value: input.slice(i, closeIdx) });
      i = closeIdx + 1;
      continue;
    }

    if (ch === "}") {
      throw new PgnSyntaxError("Malformed PGN: unexpected '}' outside comment");
    }

    // Tag pair [Key "Value"]
    if (ch === "[") {
      i += 1;
      skipHorizontalWhitespace();

      const keyStart = i;
      while (i < len && /[A-Za-z0-9_-]/.test(input[i]!)) i += 1;
      const key = input.slice(keyStart, i);
      if (!key) {
        throw new PgnSyntaxError("Malformed PGN: missing tag name inside '[...]'");
      }

      skipHorizontalWhitespace();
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

      skipHorizontalWhitespace();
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
    let matchedResult = false;
    for (const resultToken of RESULT_TOKENS) {
      if (input.startsWith(resultToken, i) && isTokenBoundary(input[i + resultToken.length])) {
        tokens.push({ type: "RESULT", value: resultToken });
        i += resultToken.length;
        matchedResult = true;
        break;
      }
    }
    if (matchedResult) {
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
    while (i < len && !/[\s(){};\[\]*$]/.test(input[i]!)) {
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
  return ch === undefined || /[\s(){};\[\]*$]/.test(ch);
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
    const hasHeaders = Object.keys(currentHeaders).length > 0;
    const hasNonCommentMovetext = currentMovetext.some((t) => t.type !== "COMMENT");
    if (hasHeaders || hasNonCommentMovetext) {
      games.push({ headers: currentHeaders, movetext: currentMovetext });
    }
    currentHeaders = {};
    currentMovetext = [];
    hasContent = false;
  }

  for (const token of tokens) {
    if (token.type === "TAG") {
      if (currentMovetext.length > 0) {
        if (currentMovetext.some((t) => t.type !== "COMMENT")) {
          flushGame();
          parenDepth = 0;
        } else {
          // Discard file-level or inter-game comments before a game's tag headers.
          currentMovetext = [];
        }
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

const SHAPE_COLOR_MAP: Record<string, BoardShapeColor> = {
  G: "green",
  R: "red",
  Y: "yellow",
  B: "blue",
};

const SHAPE_DIRECTIVE_PATTERN = /\[%(cal|csl)\s+([^\]]*)\]/gi;
const CAL_ITEM_PATTERN = /^([GRYB])([a-h][1-8])([a-h][1-8])$/i;
const CSL_ITEM_PATTERN = /^([GRYB])([a-h][1-8])$/i;

function shapeKey(shape: BoardShape): string {
  return shape.kind === "arrow"
    ? `arrow:${shape.color}:${shape.from}:${shape.to}`
    : `circle:${shape.color}:${shape.from}`;
}

function addUniqueShape(target: BoardShape[], shape: BoardShape): void {
  const key = shapeKey(shape);
  if (!target.some((existing) => shapeKey(existing) === key)) {
    target.push(shape);
  }
}

function parseShapeItem(directive: "cal" | "csl", item: string): BoardShape | null {
  const parsed = directive === "cal" ? CAL_ITEM_PATTERN.exec(item) : CSL_ITEM_PATTERN.exec(item);
  if (!parsed) return null;
  const color = SHAPE_COLOR_MAP[parsed[1]!.toUpperCase()];
  if (!color) return null;
  const from = parsed[2]!.toLowerCase();
  if (directive === "cal") {
    const to = parsed[3]!.toLowerCase();
    return from === to ? { kind: "circle", color, from } : { kind: "arrow", color, from, to };
  }
  return { kind: "circle", color, from };
}

function parseCommentAndShapes(rawComment: string): { text: string; shapes: BoardShape[] } {
  const shapes: BoardShape[] = [];
  const stripped = rawComment.replace(
    SHAPE_DIRECTIVE_PATTERN,
    (_match, rawDirective: string, rawArgs: string) => {
      const directive = rawDirective.toLowerCase() as "cal" | "csl";
      for (const rawItem of rawArgs.split(",")) {
        const item = rawItem.trim();
        if (!item) continue;
        const shape = parseShapeItem(directive, item);
        if (shape) {
          addUniqueShape(shapes, shape);
        }
      }
      return " ";
    },
  );

  const cleanedText = stripped
    .split("\n")
    .map((line) => line.replace(/[ \t]{2,}/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { text: cleanedText, shapes };
}

const NUMERIC_NAG_MAP: Record<string, NagSymbol> = {
  $1: "!",
  $2: "?",
  $3: "!!",
  $4: "??",
  $5: "!?",
  $6: "?!",
};

const INLINE_NAG_SET = new Set<string>(Object.values(NUMERIC_NAG_MAP));

function addUniqueNag(target: NagSymbol[], nag: NagSymbol): void {
  if (!target.includes(nag)) {
    target.push(nag);
  }
}

function splitSanAndInlineNag(rawSan: string): { san: string; nag?: NagSymbol } {
  const match = /^(.+?)([!?]+)$/.exec(rawSan);
  const suffix = match?.[2];
  const base = match ? match[1]! : rawSan;
  const normalized =
    base === "0-0"
      ? "O-O"
      : base === "0-0-0"
        ? "O-O-O"
        : base === "0-0+"
          ? "O-O+"
          : base === "0-0-0+"
            ? "O-O-O+"
            : base === "0-0#"
              ? "O-O#"
              : base === "0-0-0#"
                ? "O-O-O#"
                : base;
  if (suffix && INLINE_NAG_SET.has(suffix)) {
    return { san: normalized, nag: suffix as NagSymbol };
  }
  return { san: normalized };
}

function createParsedMoveNode(san: string, uci: string, fen: string): ParsedMoveNode {
  return {
    san,
    uci,
    fen,
    nags: [],
    comments: [],
    shapes: [],
    children: [],
  };
}

export function createOpeningTreeNode(
  id: string,
  san: string | null,
  uci: string | null,
  fen: string,
  ply: number,
): OpeningTreeNode {
  return {
    id,
    san,
    uci,
    fen,
    ply,
    nags: [],
    comments: [],
    shapes: [],
    children: [],
  };
}

function findOrCreateParsedChild(
  parent: ParsedMoveNode,
  san: string,
  uci: string,
  fen: string,
): ParsedMoveNode {
  const existing = parent.children.find((child) => child.san === san);
  if (existing) return existing;
  const created = createParsedMoveNode(san, uci, fen);
  parent.children.push(created);
  return created;
}

function parseMovetext(tokens: Token[]): ParsedMoveNode {
  const root = createParsedMoveNode("", "", STANDARD_STARTING_FEN);

  let cursor = 0;

  function parseLine(startNode: ParsedMoveNode, insideRav: boolean): void {
    const chess = new Chess(startNode.fen);
    let currentNode = startNode;
    let previousNode: ParsedMoveNode | null = null;

    while (cursor < tokens.length) {
      const token = tokens[cursor]!;

      if (token.type === "MOVE_NUMBER" || token.type === "RESULT") {
        cursor += 1;
        continue;
      }

      if (token.type === "NAG") {
        const mapped = NUMERIC_NAG_MAP[token.value];
        if (mapped) {
          addUniqueNag(currentNode.nags, mapped);
        }
        cursor += 1;
        continue;
      }

      if (token.type === "COMMENT") {
        const { text, shapes } = parseCommentAndShapes(token.value);
        if (text && !currentNode.comments.includes(text)) {
          currentNode.comments.push(text);
        }
        for (const shape of shapes) {
          addUniqueShape(currentNode.shapes, shape);
        }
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
        const { san, nag } = splitSanAndInlineNag(token.value);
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
        if (nag) {
          addUniqueNag(currentNode.nags, nag);
        }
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

function mergeNodeAnnotations(
  target: OpeningTreeNode,
  parsed: ParsedMoveNode,
  sourceFile: string,
): void {
  for (const nag of parsed.nags) {
    addUniqueNag(target.nags, nag);
  }
  for (const text of parsed.comments) {
    const existing = target.comments.find((entry) => entry.text === text);
    if (existing) {
      if (!existing.sources.includes(sourceFile)) {
        existing.sources.push(sourceFile);
      }
    } else {
      target.comments.push({ text, sources: [sourceFile] });
    }
  }
  for (const shape of parsed.shapes) {
    addUniqueShape(target.shapes, shape);
  }
}

export function mergeParsedTreeIntoOpeningTree(
  targetParent: OpeningTreeNode,
  parsedParent: ParsedMoveNode,
  sourceFile: string,
  pathPrefix: string[] = [],
): void {
  mergeNodeAnnotations(targetParent, parsedParent, sourceFile);

  for (const parsedChild of parsedParent.children) {
    const nextPath = [...pathPrefix, parsedChild.san];
    let targetChild = targetParent.children.find((candidate) => candidate.san === parsedChild.san);
    if (!targetChild) {
      targetChild = createOpeningTreeNode(
        nextPath.join("/"),
        parsedChild.san,
        parsedChild.uci,
        parsedChild.fen,
        targetParent.ply + 1,
      );
      targetParent.children.push(targetChild);
    }
    mergeParsedTreeIntoOpeningTree(targetChild, parsedChild, sourceFile, nextPath);
  }
}
