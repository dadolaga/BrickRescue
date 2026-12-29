# User experience

Mockups: https://claude.ai/artifact/KQ11EzYVXmUsaKdrZpNhPx

If the mockups and these documents disagree, the documents win.

## Principles

The app must be fast and need no thinking. This is a requirement, not a finishing touch.

- **Nothing to learn.** Every action has a visible button. No keyboard shortcuts to remember.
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
| I miei set | Yes | Yes | Yes | Sets with percentage and container |
| Verifica un set | Yes | Yes | Yes | Count the pieces of one set |
| Cerca i pezzi | No | No | Yes | Missing pieces of all sets |
| Smista | Yes | Yes | No | Where the piece in your hand goes |
| Vassoio | Yes | Yes | Yes | Pieces found and to be put away |
| Mancanti | Yes | Yes | Yes | Missing pieces and export |
| Stato del server | No | No | Yes | Services and catalog |

Navigation is a bottom bar on the phone and a side menu on tablet and PC. "Vassoio" always shows how many pieces are in the tray.

## Windows

"Aggiungi un set" and "Togli il set" open in a window above the page, which stays visible behind it. On the phone the window fills the screen. It closes with the X, with a tap outside, or with the back button of the device.

## Piece card on PC

The same card is used in "Cerca i pezzi" and "Verifica un set".

| Element | Action |
|---|---|
| Piece image or `+` | Adds 1 |
| `−` | Removes 1 |
| "Trovati tutti", or "Ci sono tutti" when checking a set | Adds all the missing ones |
| Color buttons above the list | Show only that color |
| Search bar | Filters by name or code |
| "Annulla l'ultima" | Undoes your last action |

- Each card shows the image, name, color and code, how many are missing in large type, and how many have been marked.
- When none are missing, the card turns green with a check mark and stays in place.
- While searching, the first result is highlighted and `Enter` adds one. This is optional and nobody needs to know it.

## Choosing the set to check

On PC, "Verifica un set" opens with a field for the number or name. If the set is already there, `Enter` opens it. If not, `Enter` adds it as a set to be sorted and opens the check straight away.

## Where to put a piece

"Dove metterlo" shows the container number as large as possible. When the pieces are split between containers, it shows each container with its quantity.

## Tray

- The main view, "Pezzi", lists pieces in order of arrival. New ones are at the bottom with a "Nuovo" label.
- Tapping a piece shows how many to put in each container, with "Messi via" and "Correggi".
- The "Nuovo" label disappears, on that device, when the piece is opened.
- The second view, "Contenitori", groups the same pieces by container.

## New pieces notice

- It appears at the top of any screen on phone and tablet, with the quantity and the name of who found the pieces. Tapping it opens the tray.
- It plays a sound only for pieces added by other people. When many arrive in a row, there is at most one sound every 5 seconds and a single notice with the total.
- If the tray is already open, the piece is added at the bottom and only the sound plays.
- The sound can be turned off from the tray, for that device.
- It works only while the app is open and the screen is on. See the HTTP limits in [Architecture](architecture.md#limits-of-http).

## Language

The user interface is in Italian. Rebrickable provides names in English, so:

- Common colors and categories are translated with a small dictionary. The rest stays in English.
- Search also understands Italian words. For example, `mattone 2x4` finds `Brick 2 x 4`.
