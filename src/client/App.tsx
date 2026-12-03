import { useEffect, useRef, useState } from "react";
import type {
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

export function App() {
  const [openingsDir, setOpeningsDir] = useState<string>("");
  const [openings, setOpenings] = useState<OpeningSummary[]>([]);
  const [selectedOpeningId, setSelectedOpeningId] = useState<string | null>(null);
  const [sessionState, setSessionState] = useState<SessionState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const controllerRef = useRef<SessionController | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function fetchOpenings() {
      try {
        setLoading(true);
        const res = await fetch("/api/openings");
        if (!res.ok) {
          throw new Error(`Failed to load Openings (${res.status})`);
        }
        const data = (await res.json()) as OpeningsListResponse;
        if (cancelled) return;
        setOpeningsDir(data.openingsDirectory);
        setOpenings(data.openings);
        if (data.openings[0]) {
          setSelectedOpeningId(data.openings[0].id);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load Openings");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    void fetchOpenings();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedOpeningId) {
      controllerRef.current = null;
      setSessionState(null);
      return;
    }

    let cancelled = false;
    async function fetchOpeningTree(openingId: string) {
      try {
        setError(null);
        controllerRef.current = null;
        setSessionState(null);
        const res = await fetch(`/api/openings/tree?id=${encodeURIComponent(openingId)}`);
        if (!res.ok) {
          throw new Error(`Failed to load Opening Tree (${res.status})`);
        }
        const { tree } = (await res.json()) as OpeningTreeResponse;
        if (cancelled) return;
        initializeSession(tree);
      } catch (err) {
        if (!cancelled) {
          controllerRef.current = null;
          setSessionState(null);
          setError(err instanceof Error ? err.message : "Failed to load Opening Tree");
        }
      }
    }

    void fetchOpeningTree(selectedOpeningId);
    return () => {
      cancelled = true;
    };
  }, [selectedOpeningId]);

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
      </header>

      {error && (
        <div className="error-banner" role="alert">
          {error}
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
            <ul className="openings-list">
              {openings.map((opening) => (
                <li key={opening.id}>
                  <button
                    type="button"
                    className={
                      opening.id === selectedOpeningId
                        ? "opening-button active"
                        : "opening-button"
                    }
                    onClick={() => setSelectedOpeningId(opening.id)}
                  >
                    <span className="opening-name">{opening.name}</span>
                    <span className="opening-count">{opening.pgnCount} PGN</span>
                  </button>
                </li>
              ))}
            </ul>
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
