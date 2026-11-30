# Nutrition data (Phase 2, decision D9)

The app ships nutrition values per 100 g for its canonical ingredients in
`src/db/seed/nutrition/values.json`. They come from two open European databases:

| Source                            | Publisher                                                                        | Version                                            | License   | Attribution                                                                  |
| --------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------- | --------- | ---------------------------------------------------------------------------- |
| BLS (Bundeslebensmittelschlüssel) | Max Rubner-Institut, Karlsruhe                                                   | 4.0 (Dec 2025), DOI 10.25826/Data20251217-134202-0 | CC BY 4.0 | "Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0" |
| CIQUAL                            | ANSES (French Agency for Food, Environmental and Occupational Health and Safety) | 2020, Zenodo record 4770202                        | CC BY 4.0 | "ANSES. 2020. Ciqual French food composition table"                          |

BLS is the primary source. CIQUAL fills gaps (dried herbs and spices, some Italian
and Mediterranean products). When EFSA publishes its open EU food composition database,
only the mapping table needs to change.

## Files

- `src/db/seed/nutrition/mapping.csv`: one row per ingredient with source, food code,
  match quality and a note. **This is the file to review and edit.**
  - `exact`: the same food
  - `close`: the same food in a slightly different form (e.g. type 405 flour for Italian 00 flour)
  - `proxy`: a similar food standing in (e.g. cow mozzarella for burrata)
  - `none`: no usable data; the recipe shows its macros as incomplete
- `src/db/seed/nutrition/values.json`: generated, do not edit by hand.
- `build_nutrition.py`: builds `values.json` from the mapping and the source files.

## Rebuild

The source files are not committed. Download them, then:

```bash
python3 -m venv .venv-nutrition && .venv-nutrition/bin/pip install openpyxl xlrd
.venv-nutrition/bin/python scripts/nutrition/build_nutrition.py \
  "BLS_4_0_Daten_2025_DE.xlsx" "Table Ciqual 2020_ENG_2020 07 07.xls"
```

The script fails if an ingredient has no mapping row, a code does not exist, or a food has
no energy value. CIQUAL foods without an energy value but with protein, fat and
carbohydrate get energy computed with the EU labelling factors (Regulation 1169/2011,
Annex XIV) and are marked `energyComputed`.
