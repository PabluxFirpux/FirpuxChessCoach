import { useCallback, useEffect, useRef, useState } from "react";
import type {
  IngestionWarning,
  OpeningSummary,
  OpeningsListResponse,
  OpeningTree,
  OpeningTreeResponse,
  PieceColor,
  PromotionPiece,
} from "../shared/types.js";
import { Chessboard } from "./components/Chessboard.js";
import { MoveTreePanel } from "./components/MoveTreePanel.js";
import { PromotionPicker } from "./components/PromotionPicker.js";
import {
  createSessionController,
  type SessionController,
  type SessionMode,
  type SessionState,
} from "./sessionController.js";

const OPPONENT_MOVE_DELAY_MS = 350;

interface PendingPromotion {
  from: string;
  to: string;
  color: PieceColor;
}

function containsOpeningId(openings: OpeningSummary[], targetId: string): boolean {
  for (const opening of openings) {
    if (opening.id === targetId || containsOpeningId(opening.children, targetId)) {
      return true;
    }
  }
  return false;
}

interface OpeningsHierarchyListProps {
  openings: OpeningSummary[];
  selectedOpeningId: string | null;
  onSelect: (id: string) => void;
  depth?: number;
}

function OpeningsHierarchyList({
  openings,
  selectedOpeningId,
  onSelect,
  depth = 0,
}: OpeningsHierarchyListProps) {
  return (
    <ul className={depth === 0 ? "openings-list" : "openings-sublist"}>
      {openings.map((opening) => (
        <li key={opening.id} className="opening-item">
          <button
            type="button"
            className={
              opening.id === selectedOpeningId
                ? "opening-button active"
                : "opening-button"
            }
            onClick={() => onSelect(opening.id)}
          >
            <span className="opening-name">{opening.name}</span>
            <span className="opening-count">{opening.pgnCount} PGN</span>
          </button>
          {opening.children.length > 0 && (
            <OpeningsHierarchyList
              openings={opening.children}
              selectedOpeningId={selectedOpeningId}
              onSelect={onSelect}
              depth={depth + 1}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

function formatMoveHistory(moves: string[]): string {
  const parts: string[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    const moveNumber = Math.floor(i / 2) + 1;
    const whiteMove = moves[i];
    const blackMove = moves[i + 1];
    parts.push(blackMove ? `${moveNumber}. ${whiteMove} ${blackMove}` : `${moveNumber}. ${whiteMove}`);
  }
  return parts.join(" ");
}

export function App() {
  const [openingsDir, setOpeningsDir] = useState<string>("");
  const [openings, setOpenings] = useState<OpeningSummary[]>([]);
  const [selectedOpeningId, setSelectedOpeningId] = useState<string | null>(null);
  const [openingTree, setOpeningTree] = useState<OpeningTree | null>(null);
  const [sessionState, setSessionState] = useState<SessionState | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const [cancelRevision, setCancelRevision] = useState<number>(0);
  const [warnings, setWarnings] = useState<IngestionWarning[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [reloading, setReloading] = useState<boolean>(false);
  const [treeLoading, setTreeLoading] = useState<boolean>(false);
  const [reloadToken, setReloadToken] = useState<number>(0);
  const controllerRef = useRef<SessionController | null>(null);
  const preferredModeRef = useRef<SessionMode>("practice");
  const selectedOpeningIdRef = useRef<string | null>(null);
  selectedOpeningIdRef.current = selectedOpeningId;
  const openingsRequestSeqRef = useRef<number>(0);

  const fetchOpenings = useCallback(async (isReload: boolean) => {
    const requestSeq = ++openingsRequestSeqRef.current;
    try {
      if (isReload) {
        setReloading(true);
      } else {
        setLoading(true);
      }
      setError(null);

      const res = await fetch("/api/openings");
      if (!res.ok) {
        throw new Error(`Failed to load Openings (${res.status})`);
      }
      const data = (await res.json()) as OpeningsListResponse;
      if (requestSeq !== openingsRequestSeqRef.current) return;

      setOpeningsDir(data.openingsDirectory);
      setOpenings(data.openings);

      const currentId = selectedOpeningIdRef.current;
      if (currentId && containsOpeningId(data.openings, currentId)) {
        if (isReload) {
          setReloadToken((n) => n + 1);
        }
      } else {
        setSelectedOpeningId(data.openings[0]?.id ?? null);
      }
    } catch (err) {
      if (requestSeq !== openingsRequestSeqRef.current) return;
      setError(err instanceof Error ? err.message : "Failed to load Openings");
    } finally {
      if (requestSeq === openingsRequestSeqRef.current) {
        setLoading(false);
        setReloading(false);
      }
    }
  }, []);

  useEffect(() => {
    void fetchOpenings(false);
  }, [fetchOpenings]);

  useEffect(() => {
    function clearSession() {
      controllerRef.current = null;
      setOpeningTree(null);
      setSessionState(null);
      setPendingPromotion(null);
      setWarnings([]);
    }

    if (!selectedOpeningId) {
      clearSession();
      setTreeLoading(false);
      return;
    }

    let cancelled = false;
    async function fetchOpeningTree(openingId: string) {
      try {
        setTreeLoading(true);
        setError(null);
        clearSession();
        const res = await fetch(`/api/openings/tree?id=${encodeURIComponent(openingId)}`);
        if (!res.ok) {
          throw new Error(`Failed to load Opening Tree (${res.status})`);
        }
        const data = (await res.json()) as OpeningTreeResponse;
        if (cancelled) return;
        setWarnings(data.warnings);
        setOpeningTree(data.tree);
        initializeSession(data.tree);
      } catch (err) {
        if (!cancelled) {
          clearSession();
          setError(err instanceof Error ? err.message : "Failed to load Opening Tree");
        }
      } finally {
        if (!cancelled) {
          setTreeLoading(false);
        }
      }
    }

    void fetchOpeningTree(selectedOpeningId);
    return () => {
      cancelled = true;
    };
  }, [selectedOpeningId, reloadToken]);

  // Schedule opponent book response after a ~350ms delay in Practice Mode.
  useEffect(() => {
    if (!sessionState?.awaitingOpponentMove) {
      return;
    }
    const timer = window.setTimeout(() => {
      const controller = controllerRef.current;
      if (!controller) return;
      controller.playOpponentMove();
      setSessionState(controller.getState());
    }, OPPONENT_MOVE_DELAY_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [sessionState?.awaitingOpponentMove, sessionState?.boardRevision]);

  // Left/Right keyboard arrow navigation in Study Mode.
  useEffect(() => {
    if (sessionState?.mode !== "study" || pendingPromotion) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      const controller = controllerRef.current;
      if (!controller) return;

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        if (controller.stepBack()) {
          setSessionState(controller.getState());
        }
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        if (controller.stepForward()) {
          setSessionState(controller.getState());
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [sessionState?.mode, pendingPromotion]);

  function initializeSession(tree: OpeningTree) {
    const controller = createSessionController(tree, {
      mode: preferredModeRef.current,
      playerColor: "white",
    });
    controllerRef.current = controller;
    setPendingPromotion(null);
    setSessionState(controller.getState());
  }

  function handleMove(from: string, to: string) {
    const controller = controllerRef.current;
    if (!controller) return;

    if (controller.isPromotionMove(from, to)) {
      setPendingPromotion({ from, to, color: controller.getState().turn });
      return;
    }

    controller.playMove(from, to);
    setSessionState(controller.getState());
  }

  function handlePromotionSelect(piece: PromotionPiece) {
    const controller = controllerRef.current;
    if (!controller || !pendingPromotion) return;
    const { from, to } = pendingPromotion;
    setPendingPromotion(null);
    controller.playMove(from, to, piece);
    setSessionState(controller.getState());
  }

  const handlePromotionCancel = useCallback(() => {
    setPendingPromotion(null);
    setCancelRevision((n) => n + 1);
  }, []);

  function runControllerAction(
    action: (controller: SessionController) => void,
    clearPendingPromotion = true,
  ) {
    const controller = controllerRef.current;
    if (!controller) return;
    if (clearPendingPromotion) {
      setPendingPromotion(null);
    }
    action(controller);
    setSessionState(controller.getState());
  }

  function handleModeChange(mode: SessionMode) {
    preferredModeRef.current = mode;
    runControllerAction((controller) => controller.setMode(mode));
  }

  function handlePlayerColorChange(color: PieceColor) {
    runControllerAction((controller) => controller.setPlayerColor(color));
  }

  function handleHint() {
    runControllerAction((controller) => controller.requestHint(), false);
  }

  function handleStepBack() {
    runControllerAction((controller) => controller.stepBack());
  }

  function handleStepForward() {
    runControllerAction((controller) => controller.stepForward());
  }

  function handleJumpToNode(nodeId: string) {
    runControllerAction((controller) => controller.jumpToNode(nodeId));
  }

  function handleFlipBoard() {
    runControllerAction((controller) => controller.flipBoard(), false);
  }

  function handleReset() {
    runControllerAction((controller) => controller.reset());
  }

  function handleReload() {
    void fetchOpenings(true);
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>FirpuxChessCoach</h1>
          {openingsDir && (
            <p className="openings-dir-label" title={openingsDir}>
              Openings Directory: <code>{openingsDir}</code>
            </p>
          )}
        </div>
        <button
          type="button"
          className="reload-button"
          onClick={handleReload}
          disabled={reloading || loading || treeLoading}
        >
          {reloading || treeLoading ? "Reloading…" : "Reload"}
        </button>
      </header>

      {error && (
        <div className="error-banner" role="alert">
          {error}
        </div>
      )}

      {warnings.length > 0 && (
        <div className="warning-banner" role="status" aria-live="polite">
          <p className="warning-banner-title">
            Skipped {warnings.length} {warnings.length === 1 ? "entry" : "entries"} while loading
            Opening:
          </p>
          <ul className="warning-list">
            {warnings.map((warning, index) => (
              <li key={`${warning.file}-${warning.gameIndex ?? "file"}-${index}`}>
                <code>{warning.file}</code>
                {warning.gameIndex !== undefined ? ` (game ${warning.gameIndex})` : ""}:{" "}
                {warning.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      <main className="app-layout">
        <aside className="sidebar">
          <h2>Openings</h2>
          {loading ? (
            <p className="muted">Loading Openings…</p>
          ) : openings.length === 0 ? (
            <p className="muted">No Openings with .pgn files found.</p>
          ) : (
            <OpeningsHierarchyList
              openings={openings}
              selectedOpeningId={selectedOpeningId}
              onSelect={setSelectedOpeningId}
            />
          )}
        </aside>

        <section className="board-panel">
          {sessionState ? (
            <>
              <div className="board-stage">
                <Chessboard
                  fen={sessionState.fen}
                  turn={sessionState.turn}
                  orientation={sessionState.orientation}
                  legalDests={sessionState.legalDests}
                  lastMove={sessionState.lastMove}
                  boardShapes={sessionState.visibleShapes}
                  hintArrows={sessionState.hintArrows}
                  boardRevision={sessionState.boardRevision + cancelRevision}
                  disabled={Boolean(pendingPromotion)}
                  onMove={handleMove}
                />
                {pendingPromotion && (
                  <PromotionPicker
                    color={pendingPromotion.color}
                    onSelect={handlePromotionSelect}
                    onCancel={handlePromotionCancel}
                  />
                )}
              </div>

              {sessionState.mode === "practice" && sessionState.offBookFeedback && (
                <div
                  key={sessionState.offBookFeedback.attemptId}
                  className="off-book-banner"
                  role="alert"
                >
                  <strong>Off-Book Move:</strong>{" "}
                  <code>{sessionState.offBookFeedback.san}</code> is not in this Opening. Try
                  again.
                </div>
              )}

              {sessionState.mode === "practice" && sessionState.isLineComplete && (
                <div className="line-complete-banner" role="status" aria-live="polite">
                  <div className="line-complete-text">
                    <strong>Line complete!</strong> You reached the end of this Line.
                  </div>
                  <div className="line-complete-actions">
                    <button
                      type="button"
                      className="action-button primary"
                      onClick={handleReset}
                    >
                      Play again
                    </button>
                    <button
                      type="button"
                      className="action-button"
                      onClick={handleStepBack}
                      disabled={!sessionState.canStepBack}
                    >
                      Step back
                    </button>
                    <button
                      type="button"
                      className="action-button"
                      onClick={() => handleModeChange("study")}
                    >
                      Switch to Study Mode
                    </button>
                  </div>
                </div>
              )}

              <p className="board-hint">
                {sessionState.mode === "study"
                  ? "Use Left/Right arrow keys, click moves in the Opening Tree, or drag candidate moves on the board. Right-click to draw arrows and circles."
                  : "Drag pieces to play legal moves. Right-click drag or right-click a square to draw arrows and circles."}
              </p>
            </>
          ) : (
            <div className="empty-board">Select an Opening to view the board.</div>
          )}
        </section>

        <section className="details-panel">
          {sessionState ? (
            <>
              <div className="details-header">
                <h2>{sessionState.openingName}</h2>
              </div>

              <div className="detail-block">
                <h3>Mode</h3>
                <div className="segmented-control" role="group" aria-label="Session mode">
                  <button
                    type="button"
                    className={
                      sessionState.mode === "practice"
                        ? "segment-button active"
                        : "segment-button"
                    }
                    onClick={() => handleModeChange("practice")}
                  >
                    Practice Mode
                  </button>
                  <button
                    type="button"
                    className={
                      sessionState.mode === "study" ? "segment-button active" : "segment-button"
                    }
                    onClick={() => handleModeChange("study")}
                  >
                    Study Mode
                  </button>
                </div>
              </div>

              {sessionState.mode === "practice" && (
                <>
                  <div className="detail-block">
                    <h3>Play as</h3>
                    <div className="segmented-control" role="group" aria-label="Player color">
                      <button
                        type="button"
                        className={
                          sessionState.playerColor === "white"
                            ? "segment-button active"
                            : "segment-button"
                        }
                        onClick={() => handlePlayerColorChange("white")}
                      >
                        White
                      </button>
                      <button
                        type="button"
                        className={
                          sessionState.playerColor === "black"
                            ? "segment-button active"
                            : "segment-button"
                        }
                        onClick={() => handlePlayerColorChange("black")}
                      >
                        Black
                      </button>
                    </div>
                  </div>

                  <div className="detail-block">
                    <h3>Controls</h3>
                    <div className="practice-controls">
                      <button
                        type="button"
                        className="action-button"
                        onClick={handleHint}
                        disabled={
                          sessionState.awaitingOpponentMove || sessionState.isLineComplete
                        }
                      >
                        Hint
                      </button>
                      <button
                        type="button"
                        className="action-button"
                        onClick={handleStepBack}
                        disabled={!sessionState.canStepBack}
                      >
                        Step back
                      </button>
                      <button type="button" className="action-button" onClick={handleReset}>
                        Reset / New line
                      </button>
                    </div>
                  </div>
                </>
              )}

              <div className="detail-block">
                <h3>Status</h3>
                {sessionState.mode === "practice" ? (
                  <p>
                    {sessionState.isLineComplete
                      ? "Line complete"
                      : sessionState.awaitingOpponentMove
                        ? "Opponent thinking…"
                        : `Your turn (${sessionState.playerColor})`}
                  </p>
                ) : (
                  <>
                    <p>
                      Turn: <strong>{sessionState.turn}</strong>
                    </p>
                    <p>
                      Tree position: <strong>{sessionState.currentNode.id}</strong>
                    </p>
                  </>
                )}
              </div>

              {(sessionState.mode === "study" || sessionState.visibleComments.length > 0) && (
                <div className="detail-block">
                  <h3>Comments</h3>
                  {sessionState.visibleComments.length > 0 ? (
                    <div className="comments-list">
                      {sessionState.visibleComments.map((comment, index) => (
                        <div key={`${comment.text}-${index}`} className="comment-card">
                          <p className="comment-text">{comment.text}</p>
                          {sessionState.visibleComments.length > 1 && comment.sources.length > 0 && (
                            <p className="comment-source">
                              Source: <code>{comment.sources.join(", ")}</code>
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="muted">No comments for this position.</p>
                  )}
                </div>
              )}

              {sessionState.mode === "study" && (
                <>
                  <div className="detail-block">
                    <h3>Controls</h3>
                    <div className="study-controls">
                      <button
                        type="button"
                        className="action-button"
                        onClick={handleStepBack}
                        disabled={!sessionState.canStepBack}
                        title="Step back (Left arrow)"
                      >
                        ← Back
                      </button>
                      <button
                        type="button"
                        className="action-button"
                        onClick={handleStepForward}
                        disabled={!sessionState.canStepForward}
                        title="Step forward along main continuation (Right arrow)"
                      >
                        Forward →
                      </button>
                      <button
                        type="button"
                        className="action-button"
                        onClick={handleFlipBoard}
                      >
                        Flip board
                      </button>
                    </div>
                  </div>

                  <div className="detail-block">
                    <h3>Candidate continuations</h3>
                    {sessionState.candidateContinuations.length > 0 ? (
                      <div className="continuation-chips">
                        {sessionState.candidateContinuations.map((child) => (
                          <button
                            key={child.id}
                            type="button"
                            className="chip continuation-button"
                            onClick={() => handleJumpToNode(child.id)}
                          >
                            {child.san}
                            {child.nags.length > 0 && (
                              <span className="move-nag">{child.nags.join("")}</span>
                            )}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="muted">No book moves from this position.</p>
                    )}
                  </div>

                  {openingTree && (
                    <div className="detail-block">
                      <h3>Opening Tree</h3>
                      <MoveTreePanel
                        root={openingTree.root}
                        currentNodeId={sessionState.currentNode.id}
                        onSelectNode={handleJumpToNode}
                      />
                    </div>
                  )}
                </>
              )}

              <div className="detail-block">
                <h3>Moves played</h3>
                {sessionState.moveHistory.length > 0 ? (
                  <p className="move-history">{formatMoveHistory(sessionState.moveHistory)}</p>
                ) : (
                  <p className="muted">Starting position</p>
                )}
              </div>
            </>
          ) : (
            <p className="muted">No Opening selected.</p>
          )}
        </section>
      </main>
    </div>
  );
}
