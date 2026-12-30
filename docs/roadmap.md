# Roadmap

Each phase has one goal and does not anticipate later ones. Davide asks for a phase with "implement phase N". Testing is up to him and does not block the next phase.

| Phase | Goal | What you have at the end |
|---|---|---|
| 0 | Check the assumptions | We know that catalog and photos work with the real pieces |
| 1 | Foundation and catalog | The app runs on the server, sets can be added and viewed |
| 2 | Check a set | Count the pieces of a set and see what is missing |
| 3 | Several people | Work together and see the same numbers |
| 4A | Sorting | With a piece in hand, the app says which container it goes in |
| 4B | Search and tray | One person finds pieces on the PC, another puts them away from the phone |
| 5 | Photos | Take a photo of a piece and the app proposes what it is |
| 6 | Missing pieces | BrickLink list and search in the other sets |

Mockup names below are the titles of the frames in the mockups.

## Phase 0: check the assumptions

**Goal:** check the external services before building on them. Only scripts in `tools/`, no app.

**Needed from Davide:** three set numbers (one old, one recent, one Technic) and about 20 photos of real pieces with their codes.

- [x] Script that downloads the Rebrickable CSV files and checks their columns
- [x] For the three sets: normal pieces, spares, minifigures, stickers and a comparison with the official total
- [x] Find out how to recognize the sticker category
- [x] Find out whether the downloadable files include `part_mappings` and `color_mappings` with BrickLink codes. If so, the Rebrickable API and key are not needed
- [x] Read the terms of use of Rebrickable and Brickognize
- [x] Script that sends the photos to Brickognize and reports how often the right piece is among the first 3 proposals
- [x] Write the results in [External services](external-services.md#phase-0-results)

**Not included:** app, Docker, database.

## Phase 1: foundation and catalog

**Goal:** the app running on the server with Davide's sets.

- [x] GitHub repository, .NET solution, React project, Dockerfile and Docker Compose
- [x] Catalog tables and `owned_set`, with migrations
- [x] Catalog import with visible progress
- [x] "I miei set" for phone and PC
- [x] Add a set by number, with preview, status and container number
- [x] Switch between built and to be sorted; remove with one confirmation
- [x] Set page with images, colors, codes and quantities
- [x] Italian dictionary for colors and categories
- [x] Credit to Rebrickable as the source of the data
- [x] "Stato del server"

**Mockups:** I miei set, Aggiungi un set, Togli un set, PC: i miei set, PC: stato del server.
**Not included:** counting, people's names, real time.

## Phase 2: check a set

**Goal:** check a set from start to finish, from phone or PC.

- [x] `operation` and `movement` tables, saved as described in [Data model](data-model.md#how-a-change-is-saved)
- [x] Count with + and −, and "Ci sono tutti"
- [x] PC: choose the set by number, adding it straight away if it is not there
- [x] PC: reusable piece card and search bar
- [x] Percentage, missing pieces and a "missing only" filter
- [x] Spares in a separate group, countable but outside the percentage
- [x] Checkboxes for instructions, stickers and box
- [x] Undo
- [x] Numbers updated immediately and corrected if the server refuses

**Mockups:** Verifica di un set, PC: quale set verificare, PC: verifica di un set.
**Not included:** automatic updates on other devices, tray.

## Phase 3: several people

**Goal:** work together without getting in each other's way.

- [x] Choose a name on entry, remembered on the device and changeable
- [x] SignalR: sets, percentages and counts updated on all devices
- [x] Names of the people working on the same set
- [x] "Lo cerco io", with expiry
- [x] Clear message when a place has already been taken
- [x] Automatic retry with the same `requestId` when the network drops

**Mockups:** Chi smista?, Verifica di un set, Posto già occupato.
**Not included:** list of all sets, sorting.

## Phase 4A: sorting

**Goal:** start from the piece in hand and know where to put it. Phone and tablet only.

- [ ] Assignment rule in `Riordina.Domain`, as a pure function
- [ ] Single list of pieces, most needed first, chosen by bag color
- [ ] Similar colors side by side, chosen with one tap
- [ ] Filters by category, size, name and code. The size comes from the piece name
- [ ] "Dove metterlo" with a very large container number
- [ ] Several identical pieces at once, split between containers
- [ ] Spares, minifigures and "In più"
- [ ] Tablet layout

**Mockups:** Smista, Filtri, Dove metterlo, Pezzo di scorta, Pezzo di minifigure, Tablet: smista.
**Not included:** tray, photos.

## Phase 4B: search and tray

**Goal:** one person finds pieces on the PC, another puts them away from the phone.

- [ ] PC: "Cerca i pezzi" for all sets, with the same piece card as the set check
- [ ] Pieces in the tray immediately removed from the ones to find
- [ ] "Lo cerco io" on the list of all sets
- [ ] Tray: list with new pieces at the bottom, containers on tap, "Messi via" and undo
- [ ] Tray: second view by container, and PC version
- [ ] Tray correction
- [ ] New pieces notice with sound, and number of pieces in the menu
- [ ] Tray updated in real time on all devices

**Mockups:** PC: cerca i pezzi, PC: vassoio, Avviso nuovi pezzi, Vassoio, Correggi il vassoio.
**Not included:** photos, export.

## Phase 5: photo recognition

**Goal:** find a piece without knowing its code.

- [ ] Photo from the phone, reduced before sending
- [ ] Brickognize behind a replaceable interface, with a 10-second timeout
- [ ] BrickLink code mapping. A code that cannot be mapped is shown as unrecognized
- [ ] Proposals with images, starting with the pieces in Davide's sets
- [ ] Variants of the same mold side by side
- [ ] Piece and color always confirmed by hand, then "Dove metterlo"
- [ ] When the service does not answer, go straight to search with filters

**Mockups:** Foto del pezzo, Conferma il pezzo, Foto non disponibile.
**Not included:** photos with several pieces, color recognition.

## Phase 6: missing pieces

**Goal:** complete the sets.

- [ ] Missing pieces of one set or all
- [ ] XML export for BrickLink and CSV export
- [ ] List of pieces without a BrickLink code, to be searched by hand
- [ ] For each missing piece, which other sets have it, or whether it is in "In più"
- [ ] Move from a set to be sorted or from "In più", with a warning that the source set will stay incomplete
- [ ] For a built set, information only. To take its pieces, first mark it as to be sorted

**Mockups:** Pezzi mancanti, PC: pezzi mancanti.
**Not included:** prices and automatic purchases.

## How to ask for a phase

```text
Read README.md, CLAUDE.md and docs/. Implement phase 1.
```

| Phase | Suggested model |
|---|---|
| 2, 3, 4A, 4B | Opus 5.6 |
| 0, 1, 5, 6 | Sonnet 5.6 |
