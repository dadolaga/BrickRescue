# API

All endpoints are under `/api` and use JSON. Every change to pieces includes `requestId` and `personId`.

## Endpoints

| Phase | Method | Path | Purpose |
|---|---|---|---|
| 1 | POST | `/catalog/import` | Start the import in the background. Its progress is in `/status` |
| 1 | GET | `/status` | State of the database and the catalog |
| 1 | GET | `/catalog/sets/{number}` | Preview. `60320` looks up `60320-1` and the other variants |
| 1 | GET, POST | `/sets` | List my sets; add a set |
| 1 | GET, PATCH, DELETE | `/sets/{id}` | Details; status and checkboxes; remove the set |
| 2 | POST | `/sets/{id}/counts` | Add or remove pieces: `delta` or `all: true` |
| 2 | POST | `/operations/{id}/undo` | Undo an action |
| 3 | GET | `/sets/{id}/actions` | Last 30 actions of everybody on a set, without those undone |
| 3 | GET, POST | `/people` | Names; add a name. A name that already exists gives back that person |
| 3 | GET, PUT | `/claims` | Who is looking for what; "Lo cerco io", or make it last longer |
| 3 | DELETE | `/claims/{id}` | Stop looking |
| 4A | GET | `/parts` | Single list of the pieces of all sets to be sorted, with their colors and the similar ones |
| 4A | GET | `/suggestions?partNum=&colorId=&quantity=` | Where to put a piece, by color and quantity |
| 4A | POST | `/placements` | Record pieces put away |
| 4A | GET | `/actions?type=place` | Last 30 actions of everybody of those types, without those undone. `type` can be repeated |
| 4B | GET | `/tray` | Pieces in order of arrival, each with the sets it goes to |
| 4B | POST | `/tray/items` | Put pieces in the tray or take them out: `delta` or `all: true` |
| 4B | POST | `/tray/placements` | From the tray to one or more sets. `items` has one or more pieces, each with its `allocations` |
| 4B | POST | `/tray/corrections` | Quantity really seen in the tray |
| 5 | POST | `/recognitions` | Photo, returns the proposals. Nothing is saved |
| 5 | GET | `/recognitions/status` | Whether Brickognize answers: `available`. Separate from `/status`, because it goes out to the internet |
| 6 | GET | `/missing?setId=` | Missing pieces of one set, or of all without `setId`, and where else they are |
| 6 | GET | `/missing/export?setId=&file=` | BrickLink XML to download. `bricklinkFiles` of `/missing` says how many files there are. The CSV is made by the web app |
| 6 | POST | `/transfers` | Move pieces from a set, or from "In più" without `fromSetId`, to the set `toSetId` |
| 6 | POST | `/sets/{id}/dismantle` | Take a built set apart: it becomes a set to be sorted with all its pieces |

## Example

Six bricks split between two sets:

```http
POST /api/placements
```

```json
{
  "requestId": "[UUID]",
  "personId": 1,
  "partNum": "3001",
  "colorId": 4,
  "allocations": [
    { "place": "bin", "setId": 1, "kind": "normal", "quantity": 4 },
    { "place": "bin", "setId": 2, "kind": "normal", "quantity": 2 }
  ]
}
```

`setId` is empty when `place` is `extra`. `/suggestions` answers with the same `allocations`, plus `toChoose` and `choices` for the pieces of minifigures: the person picks a set, and the app sends them as `minifig`, or as `extra`.

Three more pieces of a set, `POST /api/sets/7/counts`. With `"all": true` instead of `delta`, all the missing ones:

```json
{ "requestId": "[UUID]", "personId": 1, "partNum": "3001", "colorId": 4, "kind": "normal", "delta": 3 }
```

`kind` is `normal` or `spare`. The undo needs only a new `requestId` and `personId`. Both answer with the pieces and the sets as they are now:

```json
{
  "revision": 1798579142011,
  "operationId": "[UUID]",
  "type": "count",
  "personId": 1,
  "actions": [{ "id": "[UUID]", "setId": 7, "personId": 1, "partNum": "3001", "colorId": 4, "kind": "normal", "quantity": 3, "createdAt": "2026-12-29T21:22:00Z" }],
  "log": null,
  "undoneOperationId": null,
  "pieces": [{ "setId": 7, "partNum": "3001", "colorId": 4, "kind": "normal", "quantity": 3, "found": 5 }],
  "sets": [{ "id": 7, "expected": 366, "found": 129, "binPieces": 131 }],
  "tray": [],
  "parts": [{ "partNum": "3001", "colorId": 4, "missing": 20, "spares": 1, "minifigs": 0, "tray": 6 }]
}
```

`actions` has what to add to the last actions of each set, `log` what to add to those of `/actions`. Both are empty for an undo, which has `undoneOperationId` instead. `tray` is what entered or left the tray, `parts` the numbers of the moved pieces across all the sets. `quantity` is what moved, `found` the new total. The sets have all the fields of `GET /sets`: `found` counts the normal pieces, `binPieces` also the spares.

The photo is the body of `POST /api/recognitions`, a JPEG of at most 5 MB with `Content-Type: image/jpeg`. It is the only request that is not JSON. The answer:

```json
{
  "proposals": [
    { "variants": [
      { "partNum": "3069b", "name": "Tile 1 x 2 with Groove", "imageUrl": "https://…", "inSets": true },
      { "partNum": "3069a", "name": "Tile 1 x 2 without Groove", "imageUrl": "https://…", "inSets": false }
    ] }
  ],
  "unknown": [{ "code": "[BrickLink code]", "name": "…", "imageUrl": "https://…" }]
}
```

The pieces used by the sets to be sorted come first, then the order is the one of the recognizer. `unknown` has the codes with no piece in the catalog.

Three pieces from the container of set 4 to set 7, `POST /api/transfers`. It answers as the other changes:

```json
{ "requestId": "[UUID]", "personId": 1, "partNum": "3001", "colorId": 4, "fromSetId": 4, "toSetId": 7, "quantity": 3 }
```

## Responses

Errors contain a `code`. The Italian message is written by the web app.

| Response | When |
|---|---|
| 201 | Saved. Contains `operationId` and the updated sets |
| 200 | Nothing new to save: `requestId` already saved, or no piece missing (`operationId` is empty) |
| 400 | Invalid data |
| 400 `invalid_photo` | The photo is not a JPEG |
| 404 | The set, piece or action does not exist |
| 404 `catalog_empty` | The catalog has not been imported yet |
| 409 `import_running` | An import is already running |
| 409 `slot_taken` | The place is no longer free. When putting pieces away it also has `takenBy`, `takenSetId` and `newAllocations`, in the form of `/suggestions` |
| 409 `already_moved` | Cannot remove or undo, the pieces are no longer there |
| 409 `already_undone` | The action has already been undone |
| 409 `not_yours` | The action was done by someone else |
| 409 `piece_taken` | Someone else is already looking for this piece, in that set or in the list of all the sets |
| 404 `person_not_found` | The name does not exist: the app asks for it again |
| 409 `set_built` | The set is built and receives no pieces |
| 503 `recognition_unavailable` | Brickognize does not answer within 10 seconds, or answers with an error |

## Real time

SignalR on `/hubs/sorting`. Everybody receives every event.

| Event | Content |
|---|---|
| `SetUpdated` | The same content as the answer to a change of pieces, tray included: it is also used for the new pieces notice. For a set added or changed only `sets` is filled in, for a set removed only `removedSetId` |
| `ClaimsChanged` | Empty: ask `/claims` again |
| `PeopleOnline` | Every open page: person, set, piece they are on, and `holds` when the others can no longer select it |

The devices call `Here(pageId, personId, setId, piece)` when they connect and at every change of set or piece, and at every count. Without a set, the piece is in the list of all the sets. The server decides who holds a piece, so there is only one order of arrival.

Answers and events can arrive in any order. Each has a `revision`, which follows the order of the commits, and every set has the one of its numbers: a lower one than what is on screen is ignored.

After a reconnection the client reloads its data, because it may have missed events.
