# External services

| Service | Use | What we know |
|---|---|---|
| Rebrickable, CSV files | Catalog of sets, pieces and colors | Bulk data must come from these files, not from the API. They include the BrickLink codes, so no key is needed |
| Brickognize | Piece from a photo | Recognizes the shape and returns BrickLink codes with a score. It can also suggest a color, which the app does not use. Documentation at `api.brickognize.com/docs` |
| BrickLink | Shopping list | An XML file uploaded by hand to the wanted list. No API |

## Consequences

- **The person gives the color.** The photo only recognizes the shape, and similar colors are often mixed, so the color is confirmed for every piece.
- **Codes must be mapped** between BrickLink and Rebrickable. When a mapping is missing, the app says so and offers manual search.
- **Brickognize must be replaceable.** It sits behind an interface, and the app works without it.
- **Rebrickable must be credited** in the app as the source of the data.
- **Photos sent to Brickognize are no longer private.** Remove hidden data, such as the location, before sending, and frame only the piece.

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
- Checked on 2026-12-30 on the BrickLink help page, which says it is under construction. The file must not start with an XML declaration. The size limit is written for other file types, the app keeps it anyway.
- When the same list is uploaded twice, BrickLink adds up the quantities.

## Phase 0 results

Checked on 2026-12-29 with `tools/catalog-check.cs` and `tools/photo-check.cs`. How to run them is written at the top of each file.

### Rebrickable files

- Address: `https://cdn.rebrickable.com/media/downloads/<name>.csv.gz`, updated once a day. The largest, `inventory_parts`, is 14 MB compressed and has about 1.6 million rows.
- All the files and columns listed in [Data model](data-model.md#catalog-import) are there.
- `rebrickable.com` refuses scripts, but the file addresses above accept them. The app must use only those.

### Counting

| Set | Normal | Spares | Minifigures | Stickers | Official total |
|---|---|---|---|---|---|
| 5893-1 Offroad Power (2010) | 1061 | 19 | 0 | 0 | 1061 |
| 10300-1 Back to the Future Time Machine (2022) | 1862 | 59 | 8 | 2 | 1872 |
| 8275-1 Motorized Bulldozer (2007) | 1381 | 21 | 0 | 0 | 1381 |

- The official total is the `num_parts` value from Rebrickable, not the number printed on the box. It equals normal + minifigures + stickers, without spares.
- The three sets match exactly. Of all 8128 sets with at least 100 pieces, 8069 match and 59 do not. A difference is therefore not an import error by itself.
- The expected pieces of a set are fewer than the official total when it has minifigures or stickers.

### Stickers

They are the parts in the category named "Stickers", id 58. 14 parts named "Sticker" are in other categories; none is in the three sets.

### LEGO element numbers

The number printed in the LEGO instructions, such as `383201`, identifies piece and color together. The `elements` file translates it with `element_id`, `part_num` and `color_id`. The app does not use it for now.

### BrickLink codes

- `part_mappings` and `color_mappings` exist. The BrickLink rows have `ext_system` equal to `BL`. The Rebrickable API and key are not needed.
- From Rebrickable to BrickLink, `is_export_id` gives at most one code for each part and color. Every part and color of the three sets has one.
- From BrickLink to Rebrickable, 625 codes match several parts, often mold variants: `3010` matches `3010` and `3010a`. This affects 14 to 24 parts in each of the three sets, so the person must choose the variant.
- The codes are often different, for 14 to 36 parts in each set. An equal code is not proof of a match: always use the mapping.

### Brickognize

- `POST https://api.brickognize.com/predict/parts/`, a multipart form with the photo in `query_image`. No key is needed.
- The response has `items`, each with `id`, `name`, `img_url` and `score` from 0 to 1. By default proposals below 0.5 are dropped; `min_similarity_items` changes this. The app asks for 10 proposals from 0.25 up, because with a poor photo the right piece may be lower.
- `GET https://api.brickognize.com/health/` says whether the service is up.
- The documentation gives no request limit.
- **Risk:** the documentation marks this address as deprecated and does not list a replacement. The code of the website mentions API keys and paid credits. Checked again on 2026-12-30: same address, still deprecated, still no replacement and no key. If it stops working, only the photos stop.
- **Recognition rate:** 8 photos of real pieces, 8 right at the first proposal. The right piece scored 0.80 to 0.88, the second proposal never more than 0.48. The answer took 0.4 to 0.8 seconds with photos of 3 to 4 MB.
- **Limits of this test:** few photos, all of common shapes. Technic, printed pieces and mold variants were not tested.
- **Suggested color:** right for 7 photos of 8. Green was taken for Dark Green, so the person must still confirm it.
- **Mapping:** it is needed even for common pieces. The proposal `4073` is `6141` on Rebrickable. 3 of the 80 proposed codes had no Rebrickable part.

### Terms of use

| Service | What they say |
|---|---|
| Rebrickable | The files are free for personal and commercial use if Rebrickable is credited as the source. Read through a search engine, because the site refuses scripts |
| Brickognize | Personal, non-commercial use, with no guarantee. Whoever uploads a photo grants a perpetual and irrevocable license to store, publish and use it, also to train models. Removal can be requested. The terms are written for the website and do not mention the API |

## Sources

- [Rebrickable downloads](https://rebrickable.com/downloads/) and [terms](https://rebrickable.com/terms/)
- [Brickognize API](https://api.brickognize.com/docs) and [terms](https://brickognize.com/terms-of-service/)
- [CSV schema, from rb.db](https://rbdb.ojuuji.com/)
- [BrickLink XML format](https://www.bricklink.com/help.asp?helpID=207)
- [.NET support policy](https://dotnet.microsoft.com/en-us/platform/support/policy)
