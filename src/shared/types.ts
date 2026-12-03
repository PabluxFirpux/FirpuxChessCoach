export type PieceColor = "white" | "black";
export type PromotionPiece = "q" | "r" | "b" | "n";

export interface OpeningSummary {
  id: string;
  name: string;
  pgnCount: number;
}

export interface OpeningTreeNode {
  id: string;
  san: string | null;
  uci: string | null;
  fen: string;
  ply: number;
  children: OpeningTreeNode[];
}

export interface OpeningTree {
  openingId: string;
  openingName: string;
  root: OpeningTreeNode;
}

export interface OpeningsListResponse {
  openingsDirectory: string;
  openings: OpeningSummary[];
}

export interface OpeningTreeResponse {
  tree: OpeningTree;
}
