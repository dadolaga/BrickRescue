# API

All endpoints are under `/api` and use JSON. Every change to pieces includes `requestId` and, from phase 3, `personId`.

## Endpoints

| Phase | Method | Path | Purpose |
|---|---|---|---|
| 1 | POST | `/catalog/import` | Start the import in the background. Its progress is in `/status` |
| 1 | GET | `/status` | State of the database, the catalog and, from phase 5, Brickognize |
| 1 | GET | `/catalog/sets/{number}` | Preview and next free container. `60320` looks up `60320-1` and the other variants |
| 1 | GET, POST | `/sets` | List my sets; add a set |
| 1 | GET, PATCH, DELETE | `/sets/{id}` | Details; status and checkboxes; remove the set |
| 2 | POST | `/sets/{id}/counts` | Add or remove pieces: `delta` or `all: true` |
| 2 | POST | `/operations/{id}/undo` | Undo an action |
| 3 | GET, POST | `/people` | Names; add a name |
| 3 | PUT, DELETE | `/claims`, `/claims/{id}` | "Lo cerco io"; stop looking |
| 4A | GET | `/parts` | Single list of the pieces of all sets |
| 4A | GET | `/suggestions` | Containers for a piece, color and quantity |
| 4A | POST | `/placements` | Record pieces put away |
| 4B | GET | `/tray` | Pieces in order of arrival, each with its containers |
| 4B | POST | `/tray/items` | Put pieces in the tray or take them out: `delta` or `all: true` |
| 4B | POST | `/tray/placements` | From the tray to one or more containers |
| 4B | POST | `/tray/corrections` | Quantity really seen in the tray |
| 5 | POST | `/recognitions` | Photo, returns the proposals |
| 6 | GET | `/missing` | Missing pieces of one set or all, and where else they are |
| 6 | GET | `/missing/export?format=xml` or `csv` | File to download |
| 6 | POST | `/transfers` | Move a piece from a set, or from "In più", to another set |

## Example

Six bricks split between two containers:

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
    { "place": "bin", "ownedSetId": 1, "kind": "normal", "quantity": 4 },
    { "place": "bin", "ownedSetId": 2, "kind": "normal", "quantity": 2 }
  ]
}
```

Three more pieces of a set, `POST /api/sets/7/counts`. With `"all": true` instead of `delta`, all the missing ones:

```json
{ "requestId": "[UUID]", "partNum": "3001", "colorId": 4, "kind": "normal", "delta": 3 }
```

`kind` is `normal` or `spare`. The undo needs only a new `requestId`. Both answer with the pieces and the sets as they are now:

```json
{
  "operationId": "[UUID]",
  "pieces": [{ "setId": 7, "partNum": "3001", "colorId": 4, "kind": "normal", "quantity": 3, "found": 5 }],
  "sets": [{ "id": 7, "expected": 366, "found": 129, "binPieces": 131 }]
}
```

`quantity` is what moved, `found` the new total. The sets have all the fields of `GET /sets`: `found` counts the normal pieces, `binPieces` also the spares.

## Responses

Errors contain a `code`. The Italian message is written by the web app.

| Response | When |
|---|---|
| 201 | Saved. Contains `operationId` and the updated sets |
| 200 | Nothing new to save: `requestId` already saved, or no piece missing (`operationId` is empty) |
| 400 | Invalid data |
| 404 | The set, piece or action does not exist |
| 404 `catalog_empty` | The catalog has not been imported yet |
| 409 `import_running` | An import is already running |
| 409 `slot_taken` | The place is no longer free. From phase 4A it contains `newAllocations` |
| 409 `already_moved` | Cannot remove or undo, the pieces are no longer there |
| 409 `already_undone` | The action has already been undone |
| 409 `set_built` | The set is built and receives no pieces |
| 503 `recognition_unavailable` | Brickognize does not answer |

## Real time

From phase 3, SignalR on `/hubs/sorting`.

| Event | Content |
|---|---|
| `SetUpdated` | Counts and percentage of a set |
| `TrayUpdated` | Tray changes, with the person and the pieces added, used for the notice |
| `ClaimsChanged` | Who is looking for what |
| `PeopleOnline` | Who is connected and on which set |

After a reconnection the client reloads its data, because it may have missed events.
