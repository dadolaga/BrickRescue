# Requirements

## Starting point

- About 30 sets, all with a known number. The total number of pieces is unknown.
- Some sets are built. The others are mixed together, already sorted by color.
- Similar colors are often mixed in the same bag.

## Who uses it

Several family members at the same time, on different devices: Android phone, tablet and PC browser. Each person is identified by a name, with no password.

## Use cases

### Check a set

1. Enter the set number, for example `10223`. If the set is not in the app yet, it is added.
2. Count the pieces found.
3. See the percentage and the missing pieces.

### Search from the PC, put away from the phone

1. One person sees on the PC the missing pieces of all sets, from the most needed, and can filter them by color.
2. When they find pieces, they put them in a real tray and mark the quantity.
3. The other person gets a "new pieces" notice with a sound on the phone.
4. The new pieces are at the bottom of the tray list. Tapping one shows which sets it goes to.
5. They put the pieces away and confirm. Only now do the pieces count towards the sets.

### Sort the piece in your hand

1. Choose the color of the bag being emptied.
2. Find the piece in the list, with filters or with a photo.
3. The app shows the set it goes to, with its picture, name and number.
4. Confirm and move on to the next piece.

### Work on the same set together

Two people check the same set from different devices while others work on something else. Whoever is on a piece keeps it, and the others see who is looking for it.

### Complete the sets

See the missing pieces of one set or all sets, check whether other sets contain them, and export a shopping list for BrickLink.

## Functional requirements

| ID | Requirement | Phase |
|---|---|---|
| R1 | Add a set by number, even in several copies | 1 |
| R2 | See the expected pieces of a set | 1 |
| R3 | Mark a set as built or to be sorted | 1 |
| R4 | Remove a set together with its pieces | 1 |
| R5 | Count found pieces and see the missing ones | 2 |
| R6 | Track instructions, stickers and box | 2 |
| R7 | Undo the last action | 2 |
| R8 | See everyone's changes in real time | 3 |
| R9 | Mark a piece with "Lo cerco io" | 3 |
| R10 | Know which set a piece goes to | 4A |
| R11 | Filter by color, category, size, name and code | 4A |
| R12 | See the missing pieces of all sets in one list, most needed first | 4B |
| R13 | Put pieces in the tray and put them away from another device | 4B |
| R14 | Get a notice with a sound when new pieces arrive in the tray | 4B |
| R15 | Recognize a piece from a photo and confirm it | 5 |
| R16 | Export missing pieces for BrickLink and as CSV | 6 |
| R17 | Look for a missing piece in the other sets | 6 |

## Out of scope

- Photos with several pieces
- Accounts and passwords
- iPhone app
- BrickLink API, prices and automatic purchases
- Use outside the home
- Suggesting a piece in a different color
- HTTPS and automatic backups
