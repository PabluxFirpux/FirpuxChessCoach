# FirpuxChessCoach

App to rehearse chess opening lines and theory.

The goal is to create a JS application that let's you group different chess opening lines into specific folders and let's you play against an automated random movement chosen between the possible lines. It should map all the different lines into a tree structure and let the player traverse it (letting chose between playing as white or black) and when multiple respones are possible choosing one at random.
The lines will be saved in a folder as PGN files and the program should construct the tree when a folder with lines is chosen from the openings directory. It is beneficial for the lines to be stored as that with the goal of being easily shareable and interchangeable between enviroments that use this software, as well as being in plain text.
The PNG interpreter should be able to accomodate png's with comments and display them alongside the board when studying/playing.

The board UI itself should follow the rules of chess and not allow illegal moves. Also to be implemented in the future or towards the end of the project it would be good to allow the players to draw arrows on the board while thinking as you can in chess.com or lichess.org
