# Decisions

| Date | Decision |
|---|---|
| 2026-12-26 | New project, without reusing LegoReorder |
| 2026-12-26 | PostgreSQL and Docker Compose. BrickLink only for the shopping list |
| 2026-12-26 | A shared piece goes to the set with the highest percentage; if tied, to the one with fewer pieces |
| 2026-12-26 | Built sets are complete. Mold variants must be exact. Spares and minifigures do not count |
| 2026-12-26 | Sets are added and removed from the app. Working together moved to phase 3. Shared tray added |
| 2026-12-29 | Davide does the testing, and it does not block the next phase |
| 2026-12-29 | HTTPS, automatic backups and user guide dropped |
| 2026-12-29 | Speed of use on PC is a requirement |
| 2026-12-29 | A removed set leaves the app with its pieces |
| 2026-12-29 | ASP.NET Core, SignalR, React, TypeScript and Vite confirmed |
| 2026-12-29 | The tray is a list of pieces with new ones at the bottom, with a notice and a sound |
| 2026-12-29 | "Smista" on phone and tablet only. Code on GitHub |
| 2026-12-29 | Keyboard shortcuts removed: on PC people use the mouse, with buttons on every piece |
| 2026-12-29 | All documents in English, split by topic. Only the user interface is in Italian |
| 2026-12-29 | Phase 0 scripts are single C# files in `tools/`, run with `dotnet run` |
| 2026-12-29 | Rebrickable CSV files only, without API and key: they include the BrickLink codes |
| 2026-12-29 | Davide sends the test photos to Brickognize himself, with hidden data removed |
| 2026-12-29 | The whole Rebrickable catalog is imported, so any set can be added without waiting |
| 2026-12-29 | The first import starts from a button, also on the phone, not on its own |
| 2026-12-29 | The menu shows only the sections that already exist. On the phone the bottom bar appears from the second one |
| 2026-12-29 | Until counting exists, "I miei set" shows the pieces of each set and no percentages |
| 2026-12-29 | Adding and removing a set happen in a window above the page. Pages use the full width of the screen |
| 2026-12-29 | "I miei set" is a table on PC, as in the mockup, and cards on phone and tablet |
| 2026-12-29 | The page that shows the pieces of a set and the one that counts them are the same: opening a set opens its check |
| 2026-12-29 | Changing a set happens in the "Modifica" window, which also leads to "Togli il set" |
| 2026-12-29 | While checking, pieces are grouped by color, starting from the color with the most pieces, and sorted by quantity inside each color. Search results start with the names that match the words typed |
| 2026-12-29 | Undo takes away the last action of that person on that set, whatever device it was done on. The list shows the actions of everybody |
| 2026-12-29 | Keys for counting on PC, asked by Davide: `+`, `−`, `Enter`, `Tab` and `Ctrl+Z`. The buttons stay, and the keys are listed on screen |
| 2026-12-29 | Phase 3 asked by Davide for the check page: always see what the others are doing and their numbers live |
| 2026-12-29 | A name is required to use the app. Pieces counted before phase 3 stay without a name, shown as "Qualcuno", and are corrected with `−` |
| 2026-12-29 | Presence and claims go to every device: with few people there is no need to separate them by set |
| 2026-12-29 | Asked by Davide: after a second on a piece it belongs to that person and the others cannot select it. "Lo cerco io" is no longer only a notice |
| 2026-12-30 | Arrow keys also move between the pieces on PC, asked by Davide |
| 2026-12-30 | Phases 4A and 4B done together, as chosen by Davide |
| 2026-12-30 | Chosen by Davide: a piece that is in none of the sets goes to "In più" without being recorded. If a set that uses it is added later, the app does not know it is there |
| 2026-12-30 | Chosen by Davide: in "Cerca i pezzi" a piece belongs to whoever has been on it for more than a second, as when checking a set |
| 2026-12-30 | A single live event for sets and tray, so that every change has one order. `TrayUpdated` dropped |
| 2026-12-30 | "Smista": name, size and code are searched from the list. The filters window has only size and type |
| 2026-12-30 | Similar colors, containers and the assignment rule are computed by the server |
| 2026-12-30 | Asked by Davide: in "Cerca i pezzi" pieces reach the tray only when going to another piece. Until then they are being counted, on that PC only |
| 2026-12-30 | Asked by Davide, as in his new mockups: containers have no number. A set is recognized by its picture, name and number, and the second view of the tray is "Set" |
| 2026-12-30 | `bin_number` stays in the database as an order number, never shown, as in the backend mockups |
| 2026-12-30 | Several copies of the same set look the same, so the app adds "copia 1", "copia 2" after the number |
| 2026-12-30 | Asked by Davide: in the tray on the phone a closed piece shows only the total. When open, it has a line for each set, with the quantity in large bold type |
| 2026-12-30 | The browser makes the photo smaller and draws it again, which removes the hidden data. The server removes them once more before sending, and does not save the photo |
| 2026-12-30 | The other versions of a recognized piece are proposed too when a set needs one of them, because a photo cannot tell them apart. Versions are codes that differ only in the final letter |
| 2026-12-30 | From a photo the color comes from the bag and is shown above the pieces: one tap confirms piece and color |
| 2026-12-30 | Chosen by Davide: a built set is taken apart from "Mancanti", and then has all its pieces inside. Changing the status from "Modifica" stays as before |
| 2026-12-30 | Chosen by Davide: pieces in the tray are not in the missing list nor in the BrickLink file |
| 2026-12-30 | "Sposta" moves as many as possible at once. To move fewer, undo and count by hand |
| 2026-12-30 | The CSV is made by the web app, so that colors are in Italian as on screen. It uses semicolons, for Excel in Italian |
| 2026-12-30 | A few parts or colors missing from the Rebrickable lists no longer stop the catalog import |
