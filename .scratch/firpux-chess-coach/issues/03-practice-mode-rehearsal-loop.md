# 03: Practice Mode rehearsal loop

**What to build:** Deliver the full **Practice Mode** active-recall experience across the session state controller and browser UI, allowing a player to rehearse any **Opening** as White or Black against uniformly random opponent responses from the **Opening Tree** with off-book feedback, hints, pawn promotions, and leaf-node completion controls.

**Blocked by:** 01: Project scaffold & minimal Opening viewer tracer bullet

**Status:** ready-for-agent

- [ ] Players can select White or Black in **Practice Mode** (defaulting to White), automatically orienting the board to their side; when playing as Black, the app immediately plays White's first random book move
- [ ] On the player's turn, any valid child move in the **Opening Tree** at the current node is accepted and advances down that branch
- [ ] Playing an **Off-Book Move** snaps the piece back on the board and shows clear visual feedback without advancing the position
- [ ] Clicking **Hint** draws arrow(s) on the board for the valid book move(s) at the current position without auto-playing the move
- [ ] Moving a pawn to the promotion rank opens a compact promotion picker (Queen, Rook, Bishop, Knight) before checking the move against the **Opening Tree**
- [ ] On the opponent's turn, the app picks uniformly at random among immediate child moves in the **Opening Tree** and animates/renders the response after a ~350ms delay
- [ ] Reaching a leaf node displays a "Line complete" banner with actions to **Play again**, **Step back**, or **Switch to Study Mode** at that exact position, alongside an always-available **Reset / New line** control
- [ ] Session state controller tests (using a deterministic RNG) cover White/Black setup, Black auto-start, multiple valid player moves, **Off-Book Move** rejection, hint generation, promotion handling, uniform random opponent selection, step-back, reset, and leaf completion
