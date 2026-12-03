import { useEffect } from "react";
import type { PieceColor, PromotionPiece } from "../../shared/types.js";

interface PromotionPickerProps {
  color: PieceColor;
  onSelect: (piece: PromotionPiece) => void;
  onCancel: () => void;
}

const PROMOTION_OPTIONS: ReadonlyArray<{
  piece: PromotionPiece;
  label: string;
  whiteGlyph: string;
  blackGlyph: string;
}> = [
  { piece: "q", label: "Queen", whiteGlyph: "♕", blackGlyph: "♛" },
  { piece: "r", label: "Rook", whiteGlyph: "♖", blackGlyph: "♜" },
  { piece: "b", label: "Bishop", whiteGlyph: "♗", blackGlyph: "♝" },
  { piece: "n", label: "Knight", whiteGlyph: "♘", blackGlyph: "♞" },
];

export function PromotionPicker({ color, onSelect, onCancel }: PromotionPickerProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onCancel();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

  return (
    <div
      className="promotion-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Choose promotion piece"
    >
      <div className="promotion-picker">
        <p className="promotion-title">Promote pawn</p>
        <div className="promotion-options">
          {PROMOTION_OPTIONS.map((option) => (
            <button
              key={option.piece}
              type="button"
              className="promotion-option"
              aria-label={option.label}
              onClick={() => onSelect(option.piece)}
            >
              <span className="promotion-glyph" aria-hidden="true">
                {color === "white" ? option.whiteGlyph : option.blackGlyph}
              </span>
              <span className="promotion-label">{option.label}</span>
            </button>
          ))}
        </div>
        <button type="button" className="promotion-cancel" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
