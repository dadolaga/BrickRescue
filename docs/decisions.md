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
| 2026-12-29 | "Annulla l’ultima" undoes the actions done on that set in that browser tab, one at a time. The actions of other devices are not listed |
| 2026-12-29 | Keys for counting on PC, asked by Davide: `+`, `−`, `Enter`, `Tab` and `Ctrl+Z`. The buttons stay, and the keys are listed on screen |
