# External services

| Service | Use | What we know | To confirm in phase 0 |
|---|---|---|---|
| Rebrickable, CSV files | Catalog of sets, pieces and colors | Bulk data must come from these files, not from the API | File addresses, columns, whether BrickLink codes are included |
| Rebrickable, API | Only if the files have no BrickLink codes | About 1 request per second. After a 429, wait, or the address may be blocked. Header `Authorization: key <key>` | Whether it is needed at all |
| Brickognize | Piece from a photo | Recognizes the shape and returns BrickLink codes with a score. Does not give the color. Documentation at `api.brickognize.com/docs` | Address, request and response format, limits |
| BrickLink | Shopping list | An XML file uploaded by hand to the wanted list. No API | Nothing |

## Consequences

- **The person gives the color.** The photo only recognizes the shape, and similar colors are often mixed, so the color is confirmed for every piece.
- **Codes must be mapped** between BrickLink and Rebrickable. When a mapping is missing, the app says so and offers manual search.
- **Brickognize must be replaceable.** It sits behind an interface, and the app works without it.

## BrickLink file

One `ITEM` for each piece and color:

```xml
<INVENTORY>
  <ITEM>
    <ITEMTYPE>P</ITEMTYPE>
    <ITEMID>3001</ITEMID>
    <COLOR>5</COLOR>
    <MINQTY>4</MINQTY>
  </ITEM>
</INVENTORY>
```

- Files can be up to 204,800 bytes. The app splits larger lists.
- When the same list is uploaded twice, BrickLink adds up the quantities.

## Phase 0 results

To be filled in.

## Sources

- [Rebrickable API](https://rebrickable.com/api/v3/docs/)
- [CSV schema, from rb.db](https://rbdb.ojuuji.com/)
- [BrickLink XML format](https://www.bricklink.com/help.asp?helpID=207)
- [.NET support policy](https://dotnet.microsoft.com/en-us/platform/support/policy)
