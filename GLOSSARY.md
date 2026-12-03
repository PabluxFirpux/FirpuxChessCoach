# FirpuxChessCoach

Domain language for rehearsing and studying chess opening repertoires stored as local PGN collections.

## Language

**Openings Directory**:
The root folder provided at launch that contains all **Openings**.
_Avoid_: workspace, library, root folder

**Opening**:
A folder inside the **Openings Directory** representing a cohesive repertoire built recursively from all PGN files within it and its subfolders.
_Avoid_: pack, category, repertoire folder

**Opening Tree**:
A strict move-sequence tree formed by merging every **Line** and variation in an **Opening**, where transpositions remain separate branches.
_Avoid_: position graph, DAG, repertoire graph

**Line**:
A complete sequence of moves from the starting position to a leaf node in an **Opening Tree**.
_Avoid_: game, branch

**Practice Mode**:
An active-recall session where the player plays one color against random opponent responses from the **Opening Tree** without seeing upcoming book moves.
_Avoid_: drill mode, play mode, quiz mode

**Study Mode**:
An exploration session where the player freely navigates the **Opening Tree**, viewing all candidate moves and comments.
_Avoid_: browse mode, review mode

**Off-Book Move**:
A chess-legal move played in **Practice Mode** that is not present as a child of the current node in the **Opening Tree**.
_Avoid_: illegal move, wrong move, blunder
