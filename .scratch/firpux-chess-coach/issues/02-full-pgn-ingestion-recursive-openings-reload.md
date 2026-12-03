# 02: Full PGN ingestion, nested recursive Openings, warnings & Reload

**What to build:** Upgrade **Opening** discovery and PGN ingestion end-to-end so players can organize `.pgn` files into arbitrarily nested folders, drop standard multi-game and RAV-variation PGN exports from Lichess or Chess.com directly into an **Opening**, see clear warnings for any broken or unsupported games without crashing, and reload edits from disk in the UI without restarting the server.

**Blocked by:** 01: Project scaffold & minimal Opening viewer tracer bullet

**Status:** ready-for-agent

- [ ] Nested subfolders inside the **Openings Directory** are presented hierarchically, and selecting any parent **Opening** recursively merges all `.pgn` files in it and its subfolders into a single **Opening Tree**
- [ ] Single-game PGNs, multi-game PGNs, and arbitrarily nested RAV `(...)` variations are parsed into a strict move-sequence **Opening Tree** rooted at the standard starting position, keeping transpositions as separate branches
- [ ] Malformed `.pgn` files, games containing illegal moves, and games with non-standard `[FEN]` starting positions are skipped per file/game rather than crashing, and structured warnings (file name and reason) are returned by the API
- [ ] The browser UI displays a visible warning banner whenever any files or games were skipped, listing each file and reason
- [ ] A **Reload** button in the UI triggers a fresh scan of the **Openings Directory** from disk and updates the available **Openings**, **Opening Tree**, and warnings without restarting the server
- [ ] API requests reject path traversal attempts outside the configured **Openings Directory**
- [ ] Backend HTTP API tests cover recursive folder merging, multi-game and nested RAV parsing, transposition separation, malformed/illegal/custom-FEN warnings, path-traversal protection, and disk reload
