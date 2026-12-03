import { useCallback, useEffect, useRef, useState } from "react";
import type {
  IngestionWarning,
  OpeningSummary,
  OpeningsListResponse,
  OpeningTree,
  OpeningTreeResponse,
} from "../shared/types.js";
import { Chessboard } from "./components/Chessboard.js";
import {
  createSessionController,
  type SessionController,
  type SessionState,
} from "./sessionController.js";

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

export function App() {
  const [openingsDir, setOpeningsDir] = useState<string>("");
  const [openings, setOpenings] = useState<OpeningSummary[]>([]);
  const [selectedOpeningId, setSelectedOpeningId] = useState<string | null>(null);
  const [sessionState, setSessionState] = useState<SessionState | null>(null);
  const [warnings, setWarnings] = useState<IngestionWarning[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [reloading, setReloading] = useState<boolean>(false);
  const [treeLoading, setTreeLoading] = useState<boolean>(false);
  const [reloadToken, setReloadToken] = useState<number>(0);
  const controllerRef = useRef<SessionController | null>(null);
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
    if (!selectedOpeningId) {
      controllerRef.current = null;
      setSessionState(null);
      setWarnings([]);
      setTreeLoading(false);
      return;
    }

    let cancelled = false;
    async function fetchOpeningTree(openingId: string) {
      try {
        setTreeLoading(true);
        setError(null);
        setWarnings([]);
        controllerRef.current = null;
        setSessionState(null);
        const res = await fetch(`/api/openings/tree?id=${encodeURIComponent(openingId)}`);
        if (!res.ok) {
          throw new Error(`Failed to load Opening Tree (${res.status})`);
        }
        const data = (await res.json()) as OpeningTreeResponse;
        if (cancelled) return;
        setWarnings(data.warnings);
        initializeSession(data.tree);
      } catch (err) {
        if (!cancelled) {
          controllerRef.current = null;
          setSessionState(null);
          setWarnings([]);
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

  function initializeSession(tree: OpeningTree) {
    const controller = createSessionController(tree);
    controllerRef.current = controller;
    setSessionState(controller.getState());
  }

  function handleMove(from: string, to: string) {
    const controller = controllerRef.current;
    if (!controller) return;
    controller.playMove(from, to);
    setSessionState(controller.getState());
  }

  function handleReset() {
    const controller = controllerRef.current;
    if (!controller) return;
    controller.reset();
    setSessionState(controller.getState());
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
              <Chessboard
                fen={sessionState.fen}
                turn={sessionState.turn}
                legalDests={sessionState.legalDests}
                lastMove={sessionState.lastMove}
                onMove={handleMove}
              />
              <p className="board-hint">
                Drag pieces to play legal moves. Right-click drag or right-click a square to draw arrows and circles.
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
                <button type="button" className="reset-button" onClick={handleReset}>
                  Reset board
                </button>
              </div>

              <div className="detail-block">
                <h3>Status</h3>
                <p>
                  Turn: <strong>{sessionState.turn}</strong>
                </p>
                <p>
                  Tree position:{" "}
                  <strong>
                    {sessionState.currentNode ? sessionState.currentNode.id : "Off-tree"}
                  </strong>
                </p>
              </div>

              <div className="detail-block">
                <h3>Book continuations</h3>
                {sessionState.currentNode && sessionState.currentNode.children.length > 0 ? (
                  <div className="continuation-chips">
                    {sessionState.currentNode.children.map((child) => (
                      <span key={child.id} className="chip">
                        {child.san}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="muted">No book moves from this position.</p>
                )}
              </div>

              <div className="detail-block">
                <h3>Moves played</h3>
                {sessionState.moveHistory.length > 0 ? (
                  <p className="move-history">{sessionState.moveHistory.join(" ")}</p>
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
