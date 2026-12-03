import { useEffect, useRef, type ReactNode } from "react";
import type { OpeningTreeNode } from "../../shared/types.js";

interface MoveTreePanelProps {
  root: OpeningTreeNode;
  currentNodeId: string;
  onSelectNode: (nodeId: string) => void;
}

function formatMoveLabel(node: OpeningTreeNode, forceMoveNumber: boolean): string {
  const moveNumber = Math.ceil(node.ply / 2);
  const isWhiteMove = node.ply % 2 === 1;
  const san = node.san ?? "";
  if (isWhiteMove) {
    return `${moveNumber}. ${san}`;
  }
  if (forceMoveNumber) {
    return `${moveNumber}... ${san}`;
  }
  return san;
}

interface VariationSegment {
  moves: Array<{ node: OpeningTreeNode; label: string }>;
  variations: OpeningTreeNode[];
}

function collectVariationSegments(
  firstNode: OpeningTreeNode,
  initialSiblings: OpeningTreeNode[],
): VariationSegment[] {
  const segments: VariationSegment[] = [];
  let current: OpeningTreeNode | undefined = firstNode;
  let siblings: OpeningTreeNode[] = initialSiblings;
  let forceMoveNumber = true;
  let currentMoves: Array<{ node: OpeningTreeNode; label: string }> = [];

  while (current) {
    currentMoves.push({
      node: current,
      label: formatMoveLabel(current, forceMoveNumber),
    });

    if (siblings.length > 0) {
      segments.push({
        moves: currentMoves,
        variations: siblings,
      });
      currentMoves = [];
      forceMoveNumber = true;
    } else {
      forceMoveNumber = false;
    }

    const nextChild: OpeningTreeNode | undefined = current.children[0];
    siblings = current.children.slice(1);
    current = nextChild;
  }

  if (currentMoves.length > 0) {
    segments.push({
      moves: currentMoves,
      variations: [],
    });
  }

  return segments;
}

export function MoveTreePanel({ root, currentNodeId, onSelectNode }: MoveTreePanelProps) {
  const activeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeButtonRef.current?.scrollIntoView({ block: "nearest" });
  }, [currentNodeId]);

  function renderVariation(
    firstNode: OpeningTreeNode,
    siblings: OpeningTreeNode[],
    depth: number,
  ): ReactNode {
    const segments = collectVariationSegments(firstNode, siblings);
    return (
      <div className={depth === 0 ? "move-tree-mainline" : "move-tree-variation-line"}>
        {segments.map((segment) => {
          const segmentKey = segment.moves[0]?.node.id ?? `seg-${depth}`;
          return (
            <div key={segmentKey} className="move-tree-segment">
              <div className="move-tree-inline">
                {segment.moves.map(({ node, label }) => {
                  const isActive = node.id === currentNodeId;
                  return (
                    <button
                      key={node.id}
                      ref={isActive ? activeButtonRef : null}
                      type="button"
                      className={isActive ? "move-node-button active" : "move-node-button"}
                      aria-current={isActive ? "true" : undefined}
                      onClick={() => onSelectNode(node.id)}
                    >
                      {label}
                      {node.nags.length > 0 && (
                        <span className="move-nag">{node.nags.join("")}</span>
                      )}
                    </button>
                  );
                })}
              </div>
              {segment.variations.length > 0 && (
                <div className="move-tree-variations">
                  {segment.variations.map((variationNode) => (
                    <div key={variationNode.id} className="move-tree-variation">
                      {renderVariation(variationNode, [], depth + 1)}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  const isRootActive = currentNodeId === root.id;

  return (
    <div className="move-tree-panel" role="region" aria-label="Opening Tree">
      <button
        ref={isRootActive ? activeButtonRef : null}
        type="button"
        className={isRootActive ? "move-tree-root active" : "move-tree-root"}
        aria-current={isRootActive ? "true" : undefined}
        onClick={() => onSelectNode(root.id)}
      >
        Starting position
      </button>
      {root.children.length > 0 ? (
        renderVariation(root.children[0]!, root.children.slice(1), 0)
      ) : (
        <p className="muted">No moves in this Opening.</p>
      )}
    </div>
  );
}
