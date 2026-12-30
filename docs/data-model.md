# Data model

## Catalog

Imported from Rebrickable.

| Table | Fields |
|---|---|
| `catalog_set` | `set_num` PK, `name`, `year`, `num_parts`, `num_minifigs`, `image_url` |
| `part` | `part_num` PK, `name`, `category` |
| `color` | `id` PK, `name`, `rgb`, `is_trans` |
| `set_part` | `set_num`, `part_num`, `color_id`, `kind`, `quantity`, `image_url`. PK on the first four |
| `part_alias` | `bricklink_id`, `part_num`, `is_export`. PK on the first two |
| `color_alias` | `color_id` PK, `bricklink_color_id` |
| `catalog_import` | `id` PK, `finished_at`, `sets`, `parts`. One row for each completed import |

`kind` is `normal`, `spare`, `minifig` or `sticker`.

## App data

| Table | Fields |
|---|---|
| `owned_set` | `id` PK, `set_num`, `status` (`to_sort`, `built`), `bin_number`, `has_instructions`, `has_stickers`, `has_box`, `created_at`, `removed_at` |
| `person` | `id` PK, `name`, unique ignoring case |
| `operation` | `id` PK = the client's `requestId`, `type`, `person_id`, `created_at`, `undoes_operation_id` unique |
| `movement` | `id` PK, `operation_id`, `place` (`tray`, `bin`, `extra`), `owned_set_id` only for `bin`, `part_num`, `color_id`, `kind`, `quantity` not zero |
| `search_claim` | `id` PK, `person_id`, `part_num`, `color_id`, `owned_set_id` empty when global, `expires_at` |

- `bin_number` is an order number, never shown: it breaks the last tie of the [assignment rule](domain-rules.md#assignment-rule) and keeps the list of sets in order. A set to be sorted gets the lowest free one. It is unique among the sets that are present and to be sorted. It is empty for built sets.
- Found pieces are not a column: they are the sum of the movements.
- From tray to container means two movements in the same operation: −4 `tray`, +4 `bin`.
- `operation.person_id` is empty for what was counted before phase 3, when people had no name.
- `operation.type` says what was done. New types come with their phases:

| `type` | Movements |
|---|---|
| `count` | One, in a container: checking a set |
| `place` | One or more, in containers and `extra`: pieces in the hand put away |
| `find` | One, in or out of the tray |
| `store` | Out of the tray, and into containers and `extra` |
| `correct` | One, in or out of the tray, to match what is really there |
| `transfer` | Out of a container or `extra`, and into the container of another set |
| `dismantle` | Into the container of a set just taken apart, everything that was not there. Not offered to undo |
| `undo` | The opposite of another operation |

- `kind` is always `normal` in the tray and in `extra`.
- No sum may become negative.

## How a change is saved

1. Open a transaction and take a single lock with `pg_advisory_xact_lock`. With few people this is enough and avoids conflicts.
2. If the `requestId` already exists, return the current state without saving again.
3. Recompute free places and quantities.
4. If there is no place left, answer 409 with the new proposal.
5. Save the operation and its movements, commit, then notify the other devices.

## Catalog import

Files used: `sets`, `parts`, `part_categories`, `colors`, `inventories`, `inventory_parts`, `inventory_minifigs`, `inventory_sets`, `part_mappings`, `color_mappings`. Addresses and findings are in [External services](external-services.md#phase-0-results).

- A set can have several inventory versions, not always starting from 1. Use the highest.
- `is_spare` true becomes `spare`.
- Minifigure pieces come from `inventory_minifigs` and then from the minifigure's own inventory, multiplying the quantities. They become `minifig`.
- Sets contained in other sets, `inventory_sets`, are expanded in the same way.
- Pieces in the category named "Stickers" become `sticker`.
- From the mappings, keep only the rows with `ext_system` equal to `BL`. `is_export` comes from `is_export_id` and marks the code to use in the BrickLink list. `color_alias` keeps only the export code.
- Rows with the same set, piece, color and kind are added together.
- Rebrickable does not generate all the files at the same moment. A part or color used by an inventory but not listed yet is kept with its number as the name, until a later import names it. More than 100 of them stop the import.
- The import is a single transaction. If it fails, the previous catalog stays valid.
- Sets, pieces and colors are added or updated, never deleted. A set that Rebrickable no longer lists keeps its pieces.
- The import can be repeated without creating duplicates. Pieces and colors used by movements are never deleted.

## Similar colors

Similar colors have a CIEDE2000 distance of at most 20 on the `rgb` value and the same transparency. Show at most 6, closest first.
