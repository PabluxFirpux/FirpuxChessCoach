# 05: Comments, NAGs, and [%cal]/[%csl] board annotations

**What to build:** Add full PGN annotation support end-to-end across PGN parsing, **Opening Tree** merging, **Study Mode**, and **Practice Mode**, so players see clean move comments, standard move evaluation glyphs, and visual arrows/square highlights from their PGNs—immediately while studying and strictly post-move while practicing.

**Blocked by:** 02: Full PGN ingestion, nested recursive Openings, warnings & Reload; 03: Practice Mode rehearsal loop; 04: Study Mode tree navigation & variation explorer

**Status:** ready-for-agent

- [ ] Comments attached to moves across multiple PGN files that share the same node in an **Opening Tree** are collected and deduplicated, preserving source filename attribution when multiple distinct comments exist on the same node
- [ ] Embedded `[%cal ...]` and `[%csl ...]` directives are parsed into structured board arrows and square highlights and stripped from the visible comment text
- [ ] Standard PGN NAG symbols (`!`, `?`, `!!`, `??`, `!?`, `?!`) are parsed and displayed next to moves in the move tree and candidate continuations
- [ ] In **Study Mode**, the current node's comments and parsed `[%cal]`/`[%csl]` board shapes are displayed immediately as the user navigates
- [ ] In **Practice Mode**, a move's comments and parsed `[%cal]`/`[%csl]` board shapes are hidden until after that move has been played, so annotations never spoil the next move
- [ ] Sample PGN fixtures in the bundled **Openings Directory** include comments, NAGs, and `[%cal]`/`[%csl]` shapes for manual verification and testing
- [ ] Backend HTTP API tests verify comment deduplication, source attribution, `[%cal]`/`[%csl]` parsing/stripping, and NAG mapping; session controller tests verify immediate annotation visibility in **Study Mode** and post-move reveal in **Practice Mode**
