# 04: Study Mode tree navigation & variation explorer

**What to build:** Deliver the full **Study Mode** exploration experience across the session state controller and browser UI, allowing a player to freely browse every branch of an **Opening Tree**, step backward and forward with the keyboard, inspect candidate continuations, flip the board, and transition seamlessly from **Practice Mode** at any position.

**Blocked by:** 01: Project scaffold & minimal Opening viewer tracer bullet

**Status:** ready-for-agent

- [ ] Players can switch into **Study Mode** directly from an **Opening** or from **Practice Mode**, preserving the exact current node when switching from **Practice Mode**
- [ ] A clickable move-tree / variation panel alongside the board renders the **Opening Tree** and jumps the board directly to any clicked move
- [ ] Left and Right keyboard arrow keys step backward to the parent node and forward along the main continuation
- [ ] All candidate continuations available at the current node are listed and selectable in the panel (as well as playable directly on the board)
- [ ] A **Flip board** button toggles board orientation between White and Black without resetting the current node
- [ ] Session state controller tests cover node jumping, stepping backward/forward, candidate continuation listing, board flipping, and preserving position when switching from **Practice Mode** to **Study Mode**
