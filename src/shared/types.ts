export type PieceColor = "white" | "black";
export type PromotionPiece = "q" | "r" | "b" | "n";
export type NagSymbol = "!" | "?" | "!!" | "??" | "!?" | "?!";
export type BoardShapeColor = "green" | "red" | "yellow" | "blue";

export type BoardShape =
  | {
      kind: "arrow";
      color: BoardShapeColor;
      from: string;
      to: string;
    }
  | {
      kind: "circle";
      color: BoardShapeColor;
      from: string;
    };

export interface NodeComment {
  text: string;
  sources: string[];
}

export interface OpeningSummary {
  id: string;
  name: string;
  pgnCount: number;
  children: OpeningSummary[];
}

export interface OpeningTreeNode {
  id: string;
  san: string | null;
  uci: string | null;
  fen: string;
  ply: number;
  nags: NagSymbol[];
  comments: NodeComment[];
  shapes: BoardShape[];
  children: OpeningTreeNode[];
}

export interface OpeningTree {
  openingId: string;
  openingName: string;
  root: OpeningTreeNode;
}

export interface IngestionWarning {
  file: string;
  gameIndex?: number;
  reason: string;
}

export interface OpeningsListResponse {
  openingsDirectory: string;
  openings: OpeningSummary[];
}

export interface OpeningTreeResponse {
  tree: OpeningTree;
  warnings: IngestionWarning[];
}
