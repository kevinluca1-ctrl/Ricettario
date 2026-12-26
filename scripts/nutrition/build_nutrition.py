"""Build src/db/seed/nutrition/values.json from the mapping table and the source databases.

Sources (downloaded separately, never committed):
  - BLS 4.0, Max Rubner-Institut (2025), CC BY 4.0
    https://blsdb.de/download  ->  BLS_4_0_Daten_2025_DE.xlsx
  - CIQUAL 2020, ANSES, CC BY 4.0 (Zenodo record 4770202)
    https://zenodo.org/records/4770202  ->  Table Ciqual 2020_ENG_2020 07 07.xls
  - USDA FoodData Central, SR Legacy (2018), public domain: only the foods in use, committed as
    scripts/nutrition/usda_sr_legacy.csv

Usage (needs openpyxl and xlrd only with the two files):
  python scripts/nutrition/build_nutrition.py [<BLS .xlsx> <CIQUAL .xls>]

Without the two files their foods are taken from the values.json that is there: enough as long as
the mapping uses no BLS or CIQUAL code for the first time.

Values are per 100 g edible part. Only the ingredients in mapping.csv are exported.
"""

import csv
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MAPPING = ROOT / "src/db/seed/nutrition/mapping.csv"
OUT = ROOT / "src/db/seed/nutrition/values.json"
INGREDIENTS = [ROOT / "src/db/seed/ingredients.ts", ROOT / "src/db/seed/ingredientsWorld.ts"]
USDA = ROOT / "scripts/nutrition/usda_sr_legacy.csv"

FIELDS = ["kcal", "proteinG", "fatG", "satFatG", "carbsG", "sugarG", "fiberG", "saltG"]
BLS_CODES = {"ENERCC": "kcal", "PROT625": "proteinG", "FAT": "fatG", "FASAT": "satFatG",
             "CHO": "carbsG", "SUGAR": "sugarG", "FIBT": "fiberG", "NACL": "saltG"}
CIQUAL_COLUMNS = {
    "kcal": "Energy, Regulation EU No 1169/2011 (kcal/100g)",
    "proteinG": "Protein, crude, N x 6.25 (g/100g)",
    "fatG": "Fat (g/100g)",
    "satFatG": "FA saturated (g/100g)",
    "carbsG": "Carbohydrate (g/100g)",
    "sugarG": "Sugars (g/100g)",
    "fiberG": "Fibres (g/100g)",
    "saltG": "Salt (g/100g)",
}
SOURCES = {
    "BLS 4.0": {"source": "BLS", "version": "4.0 (2025)"},
    "CIQUAL 2020": {"source": "CIQUAL", "version": "2020"},
    "USDA SR Legacy": {"source": "USDA", "version": "SR Legacy (2018)"},
}


def ciqual_number(value):
    """CIQUAL uses decimal commas, '-', 'traces' and '< x' for very small values."""
    if isinstance(value, float):
        return value
    text = str(value).strip().replace(",", ".")
    if text in ("", "-"):
        return None
    if text.lower() == "traces" or text.startswith("<"):
        return 0.0
    try:
        return float(text)
    except ValueError:
        return None


def load_bls(path):
    import openpyxl

    sheet = openpyxl.load_workbook(path, read_only=True, data_only=True).worksheets[0]
    rows = sheet.iter_rows(values_only=True)
    header = next(rows)
    columns = {}
    for index, title in enumerate(header):
        if isinstance(title, str) and "[" in title and title.split(" ", 1)[0] in BLS_CODES:
            columns[BLS_CODES[title.split(" ", 1)[0]]] = index
    assert len(columns) == len(FIELDS), f"BLS columns not found: {columns}"
    foods = {}
    for row in rows:
        if row[0]:
            foods[row[0]] = {
                "name": row[1],
                **{field: (float(row[i]) if isinstance(row[i], (int, float)) else None)
                   for field, i in columns.items()},
            }
    return foods


def load_ciqual(path):
    import xlrd

    sheet = xlrd.open_workbook(path).sheet_by_index(0)
    header = [str(h).strip() for h in sheet.row_values(0)]
    code_i = header.index("alim_code")
    name_i = header.index("alim_nom_eng")
    columns = {field: header.index(title) for field, title in CIQUAL_COLUMNS.items()}
    # Some foods have no EU-regulation energy value; CIQUAL's Jones-factor energy is the fallback.
    energy_fallback = header.index("Energy, N x Jones' factor, with fibres (kcal/100g)")
    protein_fallback = header.index("Protein (g/100g)")
    foods = {}
    for r in range(1, sheet.nrows):
        row = sheet.row_values(r)
        code = str(int(row[code_i])) if isinstance(row[code_i], float) else str(row[code_i]).strip()
        food = {"name": row[name_i], **{f: ciqual_number(row[i]) for f, i in columns.items()}}
        if food["proteinG"] is None:
            food["proteinG"] = ciqual_number(row[protein_fallback])
        if food["kcal"] is None:
            food["kcal"] = ciqual_number(row[energy_fallback])
        if food["kcal"] is None and None not in (food["proteinG"], food["fatG"], food["carbsG"]):
            # EU Regulation 1169/2011, Annex XIV conversion factors.
            food["kcal"] = round(
                4 * food["proteinG"] + 4 * food["carbsG"] + 9 * food["fatG"] + 2 * (food["fiberG"] or 0), 1
            )
            food["energyComputed"] = True
        foods[code] = food
    return foods


def load_usda():
    """US values in the way European tables count: carbohydrate without fibre, salt for sodium."""
    foods = {}
    with USDA.open(encoding="utf-8") as f:
        for row in csv.DictReader(f):
            number = {key: float(value) for key, value in row.items()
                      if key not in ("fdc_id", "name") and value != ""}
            carbs = number.get("carbohydrate_by_difference_g")
            sodium = number.get("sodium_mg")
            foods[row["fdc_id"]] = {
                "name": row["name"],
                "kcal": number.get("kcal"),
                "proteinG": number.get("protein_g"),
                "fatG": number.get("fat_g"),
                "satFatG": number.get("saturated_fat_g"),
                "carbsG": None if carbs is None else max(0.0, carbs - number.get("fiber_g", 0.0)),
                "sugarG": number.get("sugar_g"),
                "fiberG": number.get("fiber_g"),
                "saltG": None if sodium is None else sodium * 2.5 / 1000,
            }
    return foods


def load_present(source):
    """The foods of one source as they are in values.json already."""
    present = json.loads(OUT.read_text(encoding="utf-8")).values()
    return {
        entry["sourceCode"]: {
            "name": entry["sourceName"],
            **{field: entry[field] for field in FIELDS},
            **({"energyComputed": True} if entry.get("energyComputed") else {}),
        }
        for entry in present
        if entry["source"] == source
    }


def main(bls_path=None, ciqual_path=None):
    # Rows may be split over several lines by the formatter. A name starts with a capital letter,
    # which tells a row from a list of allergens.
    ingredient_ids = [
        found
        for path in INGREDIENTS
        for found in re.findall(r"\[\s*'([a-z0-9_]+)',\s*['\"][^a-z]", path.read_text(encoding="utf-8"))
    ]
    with MAPPING.open(encoding="utf-8") as f:
        mapping = list(csv.DictReader(f))

    mapped = [row["ingredient_id"] for row in mapping]
    problems = []
    missing = sorted(set(ingredient_ids) - set(mapped))
    unknown = sorted(set(mapped) - set(ingredient_ids))
    duplicates = sorted({i for i in mapped if mapped.count(i) > 1})
    if missing:
        problems.append(f"ingredients without a mapping row: {missing}")
    if unknown:
        problems.append(f"mapping rows for unknown ingredients: {unknown}")
    if duplicates:
        problems.append(f"duplicate mapping rows: {duplicates}")

    databases = {
        "BLS 4.0": load_bls(bls_path) if bls_path else load_present("BLS"),
        "CIQUAL 2020": load_ciqual(ciqual_path) if ciqual_path else load_present("CIQUAL"),
        "USDA SR Legacy": load_usda(),
    }
    values = {}
    for row in mapping:
        if row["quality"] == "none":
            continue
        food = databases.get(row["source"], {}).get(row["code"])
        if food is None:
            problems.append(f"{row['ingredient_id']}: {row['source']} code {row['code']} not found")
            continue
        entry = {field: (round(food[field], 3) if food[field] is not None else None) for field in FIELDS}
        if entry["kcal"] is None:
            problems.append(f"{row['ingredient_id']}: no energy value in {row['source']} {row['code']}")
        values[row["ingredient_id"]] = {
            **entry,
            "source": SOURCES[row["source"]]["source"],
            "sourceVersion": SOURCES[row["source"]]["version"],
            "sourceCode": row["code"],
            "sourceName": food["name"],
            "quality": row["quality"],
            **({"energyComputed": True} if food.get("energyComputed") else {}),
        }

    if problems:
        print("\n".join(problems), file=sys.stderr)
        sys.exit(1)

    ordered = {key: values[key] for key in sorted(values)}
    OUT.write_text(json.dumps(ordered, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {len(ordered)} ingredients to {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    if len(sys.argv) not in (1, 3):
        sys.exit(__doc__)
    main(*sys.argv[1:])
