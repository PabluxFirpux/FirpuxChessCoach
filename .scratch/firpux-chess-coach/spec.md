# FirpuxChessCoach — Chess Opening Rehearsal & Study App

Status: ready-for-agent

## Problem Statement

Chess players who maintain opening repertoires as plain-text PGN files (exported from Lichess, Chess.com, or edited by hand) lack a lightweight, local tool to organize those PGNs into folders and rehearse them interactively. Practicing from static PGNs or full analysis boards makes it hard to test active recall against randomized opponent responses while keeping repertoire files portable, human-readable, and free of vendor lock-in.

## Solution

FirpuxChessCoach is a local Node.js web application launched via `npm` with a path to an **Openings Directory**. It recursively discovers **Openings** (folders containing `.pgn` files), parses all games and nested variations into a strict move-sequence **Opening Tree** per **Opening**, and serves a browser-based interactive chessboard UI. Players can rehearse any **Opening** as White or Black in **Practice Mode**—playing against randomized opponent book responses with off-book move feedback, hints, and post-move comments—or explore every branch, candidate move, and annotation freely in **Study Mode**, complete with right-click board arrow drawing.

## User Stories

1. As a chess player, I want to launch the application with a CLI path argument pointing to my **Openings Directory**, so that I can rehearse any repertoire stored anywhere on my computer.
2. As a developer, I want the application to default to a bundled sample **Openings Directory** when no CLI path argument is supplied, so that I can develop, demo, and test the app immediately without manual setup.
3. As a chess player, I want the application to fail fast with a clear error message if the supplied **Openings Directory** path does not exist or is not a directory, so that I immediately know why startup failed.
4. As a chess player, I want the server to print the resolved **Openings Directory** path and local URL (configurable via port environment variable) on startup without forcibly opening a browser tab, so that I can open the UI on my own terms.
5. As a chess player, I want to organize my `.pgn` files into nested folders inside the **Openings Directory**, so that I can group broad repertoires and specific sub-variations cleanly.
6. As a chess player, I want selecting a parent **Opening** folder to recursively merge all `.pgn` files in it and its subfolders into one **Opening Tree**, so that I can practice an entire opening family at once or drill into a single subfolder.
7. As a chess player, I want the app to parse single-line PGNs, multi-game PGNs, and PGNs containing nested RAV variations `(...)`, so that I can drop standard Lichess or Chess.com exports directly into an **Opening** without manual reformatting.
8. As a chess player, I want transpositions in the same **Opening** to remain separate branches in a strict move-sequence **Opening Tree**, so that move-order-specific comments stay unambiguous and replaying a **Line** is predictable.
9. As a chess player, I want the app to skip malformed `.pgn` files and games with illegal moves rather than crashing, so that one broken file does not block me from practicing the rest of my repertoire.
10. As a chess player, I want games with non-standard starting `[FEN]` headers to be skipped with a clear warning, so that the **Opening Tree** remains cleanly rooted at the standard starting position without silently ignoring data.
11. As a chess player, I want a visible warning banner in the UI listing any skipped files or games and the reason for each warning, so that I can quickly fix issues in my PGN files.
12. As a chess player, I want a **Reload** button in the UI that re-scans the **Openings Directory** from disk, so that I can edit PGN files in my editor and see updates without restarting the server.
13. As a chess player, I want unique comments from multiple PGN files that share the same move sequence to be collected and deduplicated on that node (with source filename attribution when multiple distinct comments exist), so that no study notes are silently lost.
14. As a chess player, I want embedded `[%cal ...]` and `[%csl ...]` tags stripped from visible comment text and rendered as arrows and square highlights on the board, so that Lichess/Chess.com annotations look clean and visual.
15. As a chess player, I want standard PGN NAG glyphs (`!`, `?`, `!?`, `?!`, `!!`, `??`) displayed alongside moves, so that I can see move evaluations at a glance.
16. As a chess player, I want the board UI to strictly enforce the rules of chess and forbid illegal moves, so that I always practice valid chess.
17. As a chess player, I want a pawn promotion picker (Queen, Rook, Bishop, Knight) whenever a pawn reaches the promotion rank, so that promotion moves in opening lines work accurately.
18. As a chess player, I want to choose whether to play as White or Black in **Practice Mode** (defaulting to White), with the board automatically oriented to my side, so that I can rehearse both White and Black repertoires.
19. As a chess player, I want the app to automatically play White's first random book move when I start **Practice Mode** as Black, so that I can immediately respond to White's opening move.
20. As a chess player, I want the app to accept any valid book move present in the **Opening Tree** when it is my turn in **Practice Mode**, so that I am not penalized when my repertoire contains multiple acceptable choices.
21. As a chess player, I want the app to reject and snap back any **Off-Book Move** in **Practice Mode** with clear visual feedback, so that I immediately know the move is outside my repertoire and can retry.
22. As a chess player, I want a **Hint** button in **Practice Mode** that draws arrow(s) on the board for the valid book move(s) without playing the move for me, so that I still execute the move myself to build muscle memory.
23. As a chess player, I want the opponent in **Practice Mode** to pick uniformly at random among immediate child moves in the **Opening Tree** after a ~350ms delay, so that every branch gets fair rehearsal and opponent moves are easy to follow visually.
24. As a chess player, I want move comments and embedded board shapes in **Practice Mode** to appear only after the move has been played, so that annotations never spoil the answer before I recall it.
25. As a chess player, I want a "Line complete" banner when I reach a leaf node in **Practice Mode**, with actions to **Play again**, **Step back**, or **Switch to Study Mode** at that position, so that I can seamlessly loop or inspect the line I just finished.
26. As a chess player, I want a **Reset / New line** control always available in **Practice Mode**, so that I can restart a rehearsal at any time.
27. As a chess player, I want a **Study Mode** where I can freely navigate the **Opening Tree** via a clickable move-tree / variation panel and Left/Right keyboard arrows, so that I can learn lines before rehearsing them.
28. As a chess player, I want **Study Mode** to list all candidate continuations at the current node and immediately display the current node's comments and board annotations, so that I can compare variations effortlessly.
29. As a chess player, I want a **Flip board** button in **Study Mode**, so that I can view any position from either White's or Black's perspective.
30. As a chess player, I want to draw arrows and highlight squares on the board using right-click dragging/clicking while thinking, so that I can visualize tactics and plans just like on Lichess or Chess.com.

## Implementation Decisions

- **Runtime & Architecture**: Build as a TypeScript local web application with a Node.js HTTP server serving both a JSON API and a React + Vite browser UI (per ADR-0002). The v1 application is completely stateless and file-driven; no database or user persistence layer is introduced.
- **CLI & Startup Module**: Accept an optional **Openings Directory** path from CLI arguments; fall back to the bundled sample openings directory when omitted. Validate synchronously on startup that the path exists and is a directory, exiting with a non-zero status and clear message otherwise. Respect a `PORT` environment variable (defaulting to `3000`) and log both the resolved directory and local server URL.
- **Directory Scanner & Opening Discovery**: Recursively scan the **Openings Directory** for folders containing `.pgn` files (directly or in descendants). Expose a hierarchical list of selectable **Openings** (with PGN file counts and relative identifiers) so users can select either a broad parent **Opening** or a specific subfolder.
- **PGN Parser Module**: Use a RAV-capable PGN parser paired with `chess.js` for move legality and FEN computation. Support single-game PGNs, multi-game PGNs, and arbitrarily nested RAV `(...)` variations. Parse comments, extract and strip `[%cal ...]` and `[%csl ...]` board-shape directives into structured arrow/circle annotations, and preserve standard NAG symbols (`$1`–`$6` mapped to `!`, `?`, `!!`, `??`, `!?`, `?!`). Games with non-standard `[FEN]` headers, syntax errors, or illegal moves are skipped per-game/per-file and recorded as structured warnings rather than aborting load.
- **Opening Tree Builder**: Merge all valid parsed games and variations from an **Opening** (recursively across subfolders) into a strict move-sequence **Opening Tree** rooted at the standard initial chess position (per ADR-0001). Each node stores its SAN move, UCI move, resulting FEN, move ply/color, NAGs, deduplicated comments (with source filenames when multiple unique comments exist on the same node), parsed board shapes, and ordered child nodes keyed by SAN/UCI move.
- **HTTP API Contract**:
  - Endpoint to list available **Openings** (tree/hierarchy of folders containing `.pgn` files) and any global scan warnings.
  - Endpoint to fetch the constructed **Opening Tree** and per-opening parse warnings for a chosen **Opening** identifier.
  - Endpoint to trigger a reload/re-scan of the **Openings Directory** from disk so UI reloads reflect newly added or edited `.pgn` files without restarting the server.
  - Protect against path traversal so requests can never read outside the configured **Openings Directory**.
- **Session State Controller (Client Domain Logic)**: Encapsulate **Practice Mode** and **Study Mode** state transitions in a pure, framework-agnostic TypeScript module driven by an **Opening Tree** and an injectable random number generator.
  - **Practice Mode**: Tracks chosen side (White/Black), current node pointer, move history, last off-book attempt feedback, active hint arrows, post-move visible comments/shapes, and leaf-completion status. Accepts any valid child move on the player's turn; rejects **Off-Book Moves** without advancing state; selects opponent responses uniformly at random among immediate child nodes (with the UI applying a ~350ms delay before rendering the opponent's move). Supports step-back, reset, and switching into **Study Mode** at the exact current node.
  - **Study Mode**: Tracks current node pointer, board orientation (with manual flip), candidate continuations at the current node, and immediate display of node comments and embedded shapes. Supports jumping to any node ID, stepping backward, and stepping forward along the main continuation.
- **Board & UI Layer**: Use React + Vite with `chessground` for the interactive board (providing drag-and-drop, legal destination indicators via `chess.js`, promotion picker UI, and native right-click arrow/circle drawing) and a companion panel for **Opening** selection, mode switching, warning banners, move-tree navigation, and comments.
- **Sample Fixtures**: Include a small bundled sample **Openings Directory** in the repository with well-formed PGNs (covering multiple openings, nested folders, comments, NAGs, `[%cal]`/`[%csl]` shapes, and RAV variations) for development, demos, and testing.

## Testing Decisions

- **What makes a good test**: Tests verify external behavior and user-observable outcomes through high-level public seams rather than asserting on private helpers or internal data plumbing. Tests use real temporary or fixture PGN directories on disk and deterministic RNG injection instead of mocking the filesystem or chess engine.
- **Test runner**: Vitest configured via `npm test` in `package.json`.
- **Modules & seams tested**:
  1. **Backend HTTP API seam (`createApp(openingsDir)`)**: Tested against real fixture and temporary **Openings Directories** on disk. Covers invalid directory handling, recursive **Opening** discovery, path-traversal rejection, multi-game and nested RAV PGN parsing, strict move-sequence **Opening Tree** merging (including non-merging of transpositions), comment deduplication with source attribution, `[%cal]`/`[%csl]` extraction and text stripping, NAG mapping, malformed PGN and custom-`[FEN]` warning reporting, and disk reload behavior.
  2. **Frontend Session State Controller seam**: Tested directly as a pure module with an **Opening Tree** and deterministic RNG. Covers **Practice Mode** (White and Black setup, auto-play of White's first move as Black, accepting multiple valid book moves, rejecting **Off-Book Moves**, uniform random opponent selection, hint arrow generation, pawn promotion handling, post-move comment/shape visibility, leaf-node completion, step-back, reset, and switching to **Study Mode** at the current node) and **Study Mode** (node jumping, stepping backward/forward, candidate continuation listing, board flipping, and immediate comment/shape visibility).
- **Prior art**: Greenfield repository — no existing tests yet; these two seams establish the testing baseline for the project.

## Out of Scope

- Database storage, user accounts, authentication, or cloud sync.
- Spaced-repetition scheduling, mastery scoring, or persistent accuracy/streak statistics.
- FEN-keyed transposition merging (graph/DAG repertoire representation).
- In-app PGN editing or saving changes back to `.pgn` files on disk.
- Support for custom `[FEN]` mid-game starting positions.
- Chess engine evaluation (e.g., Stockfish integration).
- Desktop packaging (Electron / Tauri) or mobile-native apps.

## Further Notes

- Domain vocabulary is defined in `GLOSSARY.md`; architectural trade-offs are recorded in `docs/adr/0001-strict-move-sequence-tree.md` and `docs/adr/0002-local-node-web-app.md`.
- `README.md` must remain untouched unless explicitly requested by the user.
