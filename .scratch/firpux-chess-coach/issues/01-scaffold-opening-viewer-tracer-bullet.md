# 01: Project scaffold & minimal Opening viewer tracer bullet

**What to build:** Establish the TypeScript Node.js + React/Vite web application and Vitest test harness so a player can launch the app via `npm`, point it at an **Openings Directory** (or default to a bundled sample directory), select an **Opening** in the browser UI, and view an interactive chessboard that enforces legal chess moves and supports right-click arrow drawing.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Running `npm start -- <path>` starts the local server against the specified **Openings Directory**, logging the resolved directory and local URL (respecting `PORT`, defaulting to `3000`) without forcibly opening a browser tab
- [ ] Running `npm run dev` (or omitting the path argument) defaults to a bundled sample **Openings Directory** containing valid sample PGN files
- [ ] Supplying a non-existent path or non-directory fails fast at startup with a non-zero exit code and a clear error message
- [ ] The server lists available **Openings** and serves a basic **Opening Tree** constructed from single-line PGNs in the chosen **Opening**
- [ ] The browser UI displays the list of **Openings**, lets the user select one, and renders an interactive `chessground` board backed by `chess.js` that rejects illegal chess moves and supports right-click arrow/circle drawing
- [ ] Both testing seams (the backend HTTP app factory against real fixture/temp directories and the pure session state controller) are wired up and passing under `npm test`
