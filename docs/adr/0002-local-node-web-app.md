# Local Node.js web server with browser UI

We run FirpuxChessCoach as a local Node.js server launched via `npm` with an **Openings Directory** path argument, serving a browser-based React + Vite + `chessground` UI. This gives direct access to arbitrary local PGN directories on disk while leveraging Lichess-grade web chessboard ergonomics (including right-click arrow drawing) without desktop packaging overhead.

## Considered Options

- **Electron / Tauri desktop app**: provides native filesystem dialogs and a standalone window, but adds heavy build, packaging, and cross-platform maintenance overhead for a local CLI-launched tool.
