# User experience

Mockups: https://claude.ai/artifact/KQ11EzYVXmUsaKdrZpNhPx

If the mockups and these documents disagree, the documents win.

## Principles

The app must be fast and need no thinking. This is a requirement, not a finishing touch.

- **Nothing to learn.** Every action has a visible button. The [keys for counting](#keys-on-pc) are an extra, and the screen shows them.
- **Immediate response.** The number changes on tap, without waiting for the server. If the server refuses, the number goes back and a message appears.
- **Instant search.** The full list is loaded once and filtered in the browser.
- **No confirmation dialogs,** except when removing a set. Mistakes are fixed with undo.
- **The list does not jump.** It is sorted when opened or filtered, then items stay in place while counting.
- **The whole screen is used.** Pages have no maximum width: a larger screen shows more sets and more pieces.
- **Large targets.** At least 44 px, reachable with one hand on the phone.

## Screens

| UI name | Phone | Tablet | PC | Purpose |
|---|---|---|---|---|
| Chi smista? | Yes | Yes | Yes | Choose your name |
| I miei set | Yes | Yes | Yes | Sets with picture, number and percentage |
| Verifica un set | Yes | Yes | Yes | Count the pieces of one set |
| Cerca i pezzi | No | No | Yes | Missing pieces of all sets |
| Smista | Yes | Yes | No | Where the piece in your hand goes |
| Vassoio | Yes | Yes | Yes | Pieces found and to be put away |
| Mancanti | Yes | Yes | Yes | Missing pieces and export |
| Stato del server | No | No | Yes | Services and catalog |

Navigation is a bottom bar on the phone and a side menu on tablet and PC. "Vassoio" always shows how many pieces are in the tray.

## How a set is shown

A set is always recognized in the same way: its picture, its name and its number. No other number is written on the containers or on the screen. With several copies of the same set, the number is followed by which copy it is.

## Windows

"Aggiungi un set", "Modifica" and "Togli il set" open in a window above the page, which stays visible behind it. On the phone the window fills the screen. It closes with the X, with a tap outside, or with the back button of the device.

"Modifica" holds the status of the set, the checkboxes for instructions, stickers and box, and the link to "Togli il set".

## Piece card on PC

The same card is used in "Cerca i pezzi" and "Verifica un set".

| Element | Action |
|---|---|
| Piece image or `+` | Adds 1 |
| `−` | Removes 1 |
| "Trovati tutti", or "Ci sono tutti" when checking a set | Adds all the missing ones |
| Color buttons above the list | Show only that color |
| Search bar | Filters by name or code |
| "Annulla la mia ultima" | Undoes your last action, not those of the others |
| "Lo cerco io" | Keeps the piece for you also while you are on others |

- Each card shows the image, name, color and code, how many are missing in large type, and how many have been marked.
- In "Cerca i pezzi" the large number is how many are still to be found, and the one between `−` and `+` is how many are in the tray.
- When none are missing, the card turns green with a check mark and stays in place.

### Keys on PC

The keys act on the selected piece, with a blue border. A click on a card selects it too.

| Key | Action |
|---|---|
| `+`, `−` | Adds or removes 1 |
| `Enter` | Marks all the missing ones and goes to the next piece that is not complete |
| Arrows | Move between the pieces: left and right to the previous or next one, up and down to the row above or below |
| `Tab`, `Shift+Tab` | Next or previous piece |
| `Ctrl+Z` | Undoes the last action and goes back to that piece. While writing in the search bar it corrects the text |
| A letter or a number | Starts a new search |

From the search bar, `Enter`, `Tab` or the down arrow goes to the first piece to be found, without counting it.

## Choosing the set to check

On PC, "Verifica un set" opens with a field for the number or name. If the set is already there, `Enter` opens it. If not, `Enter` adds it as a set to be sorted and opens the check straight away.

## Working together

- On entry the app asks "Chi smista oggi?" and remembers the name on that device. "Cambia nome" is in the side menu, and on the phone in the circle at the top of "I miei set".
- Each person has a color, the same on all devices.
- The side menu shows who is connected and on which set. "I miei set" shows them on the row of the set.
- "Cerca i pezzi" works in the same way, for the list of all the sets.
- While checking a set, "Su questo set" shows the piece each of the others is on, with its count changing live. On phone and tablet it is above the buttons at the bottom. Pressing it goes to that piece.
- On the piece card, the others appear with their color and name. When they count, the card shows for a few seconds how many, for example "+3 Mamma".
- After a second on a piece it is yours: for the others the card turns gray, its buttons stop working and they read "Lo cerca" and your name. `Tab`, `Enter` and the arrows skip it.
- On phone and tablet you are on the last piece you touched or counted. Touching it again leaves it.
- "Ultime azioni" lists what everybody did, with name and time. Many taps in a row on the same piece are one line.
- When the network drops, a red notice says so. What is counted in the meantime is saved when it comes back, as long as the page stays open.

## Checking a set

- Pieces are grouped by color. In each group the pieces needed in the largest number come first.
- The search bar stays on screen while scrolling. When the search or a filter changes, the list goes back to the first result.
- After the colors come the spares, which can be counted, and the minifigure pieces, which are only listed.
- On phone and tablet each piece is a row. The buttons at the bottom undo the last action and show only the missing pieces.
- On PC a column on the right, also fixed while scrolling, shows percentage, checkboxes, last actions and undo. The picture of the set is next to the title.
- A built set shows its pieces without counting.

## Searching the pieces of all sets

- One list, starting from the pieces needed in the largest number. It is sorted again only when the search or the color changes.
- While you are on a piece you are still counting it: the card says "In conto" and nothing reaches the tray. When you go to another piece, to the search, to another page or click elsewhere, the total goes in the tray at once, with a single notice for the others.
- During the count, undo takes away the last tap. After it, undo takes away the whole count of that piece.
- The colors with the most pieces come first. "Altri colori" shows the rest.
- On the right: how many pieces are in the tray, who is searching, last actions and keys.

## Sorting

- "Smista" asks for the color of the bag and remembers it on that device. Next to it are the similar colors, one tap away. "Altri colori" changes bag.
- The search bar filters by name, size or code. "Filtri" has size and type, only with choices that exist in that color.
- After "Messo via" the list comes back where it was, with the same color and without search and filters.
- Pieces that no set misses are at the bottom, with "solo scorta", "minifigure" or "completo". They can be opened too.
- "Annulla l'ultimo" undoes the last piece put away by that person.
- On the phone the list and the set take turns on the screen. On the tablet they are side by side, with the last pieces put away by everybody.

## Photo of a piece

The camera button next to the search opens "Fotografa il pezzo". "Scatta" opens the camera of the device.

- "Qual è il tuo?" shows the photo, the color and the possible pieces. The color of the bag is already selected, and it can be changed there. Tapping a piece confirms both piece and color, and opens "Dove metterlo".
- Each piece says how many are to be found in that color, or "non in questo colore", or "non è nei tuoi set". The order does not change with the color.
- Almost identical versions are side by side, with a warning to look at the difference.
- A code that is not in the catalog is shown as not recognized and cannot be chosen.
- "Non è lui" goes back to the proposals. After "Messo via" the list comes back, ready for the next piece.
- "Nessuno di questi, cerco a mano" opens the filters.
- When the service does not answer, the main button is "Cerca con i filtri". "Riprova la foto" is below it.
- On the tablet all this happens beside the list.

"Stato del server" says whether the service answers.

## Missing pieces

"Mancanti" lists what to buy, for one set or for "Tutti i set", starting from the pieces missing in the largest number.

- "Scarica per BrickLink" downloads the list for BrickLink, split in several files if needed. "Scarica il CSV" downloads the same list to be read.
- Pieces without a BrickLink code are at the bottom, under "Da cercare a mano".
- Each piece says where else it is. "Sposta" moves it, and says if the source set stays incomplete. With all the sets on screen it moves to the set the assignment rule would choose, named on the button.
- A built set has "Smontalo": it becomes a set to be sorted with its pieces inside. "Modifica" still makes it a set to be sorted as before, with only what had been counted.
- "Annulla l'ultimo spostamento" undoes the last move of that person.
- With the mouse it is a table, on phone and tablet each piece is a card. On the phone the download buttons stay at the bottom.

## Where to put a piece

"Dove metterlo" shows the picture of the set as large as possible, with its name and number. When the pieces are split, it shows each set with its quantity.

The sets on screen do not change on their own while the person is walking there. If the place has been taken in the meantime, the app saves nothing, says who took it and shows the new set.

## Tray

- The main view, "Pezzi", lists pieces in order of arrival. New ones are at the bottom with a "Nuovo" label.
- On phone and tablet a closed piece shows only how many there are in all. Tapping it opens a line for every set it goes to, with the quantity to put there in large bold type next to the picture, name and number of the set, and then "Messi via" and "Correggi".
- The "Nuovo" label is only for pieces found by others. It disappears, on that device, when the piece is opened, or on PC when leaving the tray.
- The second view, "Set", groups the same pieces by set, and puts away all those of one set together.
- On PC "Pezzi" is a table with everything already open.
- "Annulla l'ultima" undoes the last thing that person put away or corrected.

## New pieces notice

- It appears at the top of any screen on phone and tablet, with the quantity and the name of who found the pieces. Tapping it opens the tray.
- It plays a sound only for pieces added by other people. When many arrive in a row, there is at most one sound every 5 seconds and a single notice with the total.
- On PC there is no notice, and the sound plays only while the tray is open.
- If the tray is already open, the piece is added at the bottom and only the sound plays.
- The sound can be turned off from the tray, for that device.
- It works only while the app is open and the screen is on. See the HTTP limits in [Architecture](architecture.md#limits-of-http).

## Language

The user interface is in Italian. Rebrickable provides names in English, so:

- Common colors and categories are translated with a small dictionary. The rest stays in English.
- Search also understands Italian words. For example, `mattone 2x4` finds `Brick 2 x 4`.
