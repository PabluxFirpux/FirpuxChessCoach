# Strict move-sequence Opening Tree over transposition graph

We model each **Opening** as a strict move-sequence **Opening Tree** rather than a FEN-keyed transposition graph (DAG). Reaching the same board position via different move orders stays on separate branches so move-order-specific comments remain unambiguous, cycles cannot occur, and replaying a **Line** is predictable.

## Considered Options

- **FEN-keyed DAG**: merges transpositions automatically, but creates ambiguous comment ownership when different move orders converge and complicates tree navigation and cycle handling.
