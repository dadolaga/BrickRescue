# Domain rules

## Terms

| Term | Meaning |
|---|---|
| Piece | Exact Rebrickable part number plus color. Two mold variants are two different pieces |
| Expected | Normal pieces of a set, without spares, minifigures and stickers |
| Found | Normal pieces recorded in the set's container |
| Missing | Expected − found |
| To find | Sum of the missing pieces of all sets to be sorted − pieces in the tray, never below zero |
| Percentage | Found ÷ expected, rounded down. It is 100% only when nothing is missing |
| Container | Box of a set to be sorted. It has no number: people recognize it by the set, with its picture, name and number |
| Tray | Single shared place for pieces that were found but not yet put away |
| Extra ("In più") | Container for pieces that no set needs |

## What counts

- **Built sets** are complete and receive no pieces.
- **Spares** stay with their set but do not count towards the percentage.
- **Minifigures** are not counted. Their pieces go in the set's container.
- **Instructions, stickers and box** are three checkboxes, outside the percentage.

## Assignment rule

Only sets to be sorted take part. Built and removed sets do not.

1. Candidates are the sets missing at least one unit of the piece.
2. The highest percentage wins.
3. If tied, the set with fewer expected pieces wins.
4. If still tied, the lowest [order number](data-model.md#app-data) wins. People never see it.
5. If there are more pieces than the winner needs, the rest goes to the next candidate, in the same order.
6. For what is left, look for sets that list the piece as a spare not yet found, in the same order. Record it as a spare.
7. For what is still left, if it is a minifigure piece, the app shows the sets whose minifigures still lack it and the person chooses, or says "In più". It is not counted.
8. Everything else goes to "In più".

Compare percentages as whole numbers (`foundA × expectedB` against `foundB × expectedA`), not as rounded values.

| Case | Set A, 100 pieces | Set B, 50 pieces | Set C, 200 pieces | Result |
|---|---|---|---|---|
| Start, needed by A and B | 0% | 0% | not needed | **B** |
| A is further ahead | 40% | 20% | not needed | **A** |
| C is further ahead but already has the piece | 40% | 20% | 90% | **A** |
| B is built | 0% | built | not needed | **A** |
| Needed only as a spare of B | already complete | spare missing | not needed | **B**, as a spare |
| Needed by no one | already complete | already complete | already complete | **In più** |
| 6 pieces: A is missing 4, B is missing 12 | 77% | 31% | not needed | **4 in A, 2 in B** |

A piece that is in no set to be sorted goes to "In più" without being recorded.

## Tray

- A piece in the tray is no longer to be found, but it counts towards a percentage only once it reaches a container.
- A piece in the tray does not belong to a set yet. The app works out the containers every time it shows the tray.
- The list is in order of arrival. New pieces are added at the bottom on their own.
- If more units arrive of a piece already in the list, the quantity changes on the same row.
- Correcting means entering how many pieces are really there. If there are fewer, the missing ones go back to the pieces to find.

## Several people at once

- Every tap is saved as an addition or a removal, never as a total. If two people add 2 and 3, the result is +5. In "Cerca i pezzi" the taps on a piece are saved together when the person leaves it.
- "Ci sono tutti" and "Trovati tutti" are computed by the server from what is missing at that moment.
- If someone else has taken the proposed place, the server saves nothing and answers with the new places.
- If only the order of the percentages has changed and the place is still free, the server accepts: the person has already put the piece where the app said.
- While checking a set, whoever stays on a piece for more than a second is looking for it, and the others can no longer select it. If two people arrive together, the first one keeps it.
- The same happens in "Cerca i pezzi", the list of all the sets. The two are separate: a piece held there can still be counted while checking a set.
- The piece is free again when that person moves to another one, leaves the page or loses the connection.
- "Lo cerco io" keeps the piece also while that person is on other pieces.
- Both expire after 10 minutes without activity by that person on that piece.
- This is about choosing a piece, not about saving: what someone has already counted, for example while the network was down, is saved anyway if there is still place.

## Undo

- Undo reverses a whole action, even when it involves several containers.
- It applies to the last action of the person who presses it, not to other people's.
- It adds the opposite movements. History is never deleted.
- If the pieces have moved in the meantime, for example from the tray to a container, the app says so and does not undo.

## Missing pieces

- The list has what the sets to be sorted still miss, without the pieces in the tray: those are not to be bought. For one set, the tray pieces taken away are the ones the assignment rule gives to it.
- A piece without a BrickLink code, for the part or for the color, is listed apart and is not in the file.
- A piece can be elsewhere in "In più", in the container of another set, or in a built set.
- Pieces can be moved from "In più" or from a set to be sorted to a set that misses them. The spares of the source leave first, because they do not change its percentage.
- A built set gives no pieces. From the list it can be taken apart: it becomes a set to be sorted with all its normal and minifigure pieces in the container. Its spares are not counted, because they may be anywhere.

## Adding, building and removing a set

- The same set can be owned in several copies, each with its own container. After the set number the app says which one it is, for example "7642, copia 2". Copies are numbered in the order they were added, so when one is removed the later ones move down by one.
- When a set becomes built, it is complete.
- When it goes back to being sorted, it keeps its previous counts.
- When it is removed, it leaves the app with all its pieces. The tray and the other sets do not change. If it is added again, it starts from zero.

## Side effects to know about

- At the start, shared pieces almost always go to small sets, which are completed first. If pieces are lost, the gaps end up in the large sets.
- An almost identical piece does not replace the expected one. It goes to another set or to "In più", and the original stays missing.
