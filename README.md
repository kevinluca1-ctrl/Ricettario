# Ricettario

Recipe archive, home kitchen ERP and culinary atlas for Android (web later).
Expo (React Native), TypeScript, local SQLite. German, English and Italian from day one.

- Product and development plan: [docs/PLAN.md](docs/PLAN.md)
- Rules for Claude Code: [CLAUDE.md](CLAUDE.md)

## Status

| Phase             | What                                                               | State                                       |
| ----------------- | ------------------------------------------------------------------ | ------------------------------------------- |
| 0                 | Project setup                                                      | Done, tag `v0.1-phase0`                     |
| 1                 | Recipe archive (manual)                                            | Done, tag `v0.2-phase1`                     |
| 2                 | Scaling, units, nutrition, diets, cooking mode                     | Built, device check pending (`v0.3-phase2`) |
| 3b (offline part) | Dish dictionary and marked suggestions                             | Next                                        |
| 3                 | Backend and AI import (URL, PDF, DOCX, handwritten scans)          | Planned                                     |
| 4 to 10           | AI enrichment, inventory, shopping, export, prices, Discover, sync | Planned                                     |

## What works today

Everything below runs offline on the phone; the local database is the source of truth.

### Recipes

- Create, edit and delete recipes; title, description, servings, yield, prep, cook and rest times, difficulty, notes, source, local dish name.
- **Ingredients:** amount (accepts `1,5`, `1/2`, `1 ½`), unit, preparation, groups ("For the sauce"), optional ingredients (with a checkbox to count them in nutrition values), and **alternatives** ("basmati rice, or long grain rice"). While typing, names are matched to a dictionary of 345 canonical ingredients in DE/EN/IT.
- **Steps** with temperature, time and a timer option. Ingredients and steps are reordered in a full-screen reorder view.
- **Special equipment** from a library of 58 items in four groups (cooking equipment, electric helpers, baking tins, special tools), each optional or with alternatives. Basic items (stove, camping stove, standard oven, pots, pans, knives, cutting boards) are assumed and not listed.
- **Cuisine, course and tags** from a translated library (17 courses, 32 cuisines, 75 tags in five groups); custom entries only when nothing matches, then reusable.
- **Photos** from camera or gallery, stored in the app (shrunk to 1600 px), cover photo, full-screen viewer, **non-destructive crop** (drag and pinch, re-croppable anytime).
- **Variants** (personal or regional): a linked copy including photos; the original is never changed.
- **Recipe page:** cuisine and course with flags and icons, a facts panel (total time with breakdown, difficulty, servings), compact tag pills, and an educational section one tap deeper (origin, themes, variants, source).

### Culinary atlas

- Place hierarchy: Germany (16 states, culinary areas, cities), Italy (20 regions, areas, cities), **Sardinia in detail** (24 historic subregions, towns, Sardinian local names such as _Gaddura_, _Tempiu_, _Casteddu_), Austria by state and 43 more countries.
- Origin picker (drill down or search in every language and local names), "also typical in", 40 themes (history and tradition, seasons, festivals, occasions, dietary traditions).

### Finding recipes

- Search titles, local names and ingredients; filter by cuisine, course, tag, **origin (including everything below it)**, theme, **diet** and **nutrition per portion** (energy, protein, carbs, fat, sugar).
- Random recipe (dice) within the current search and filters.

### Cooking

- **Servings stepper** with kitchen rounding: 5 g steps, quarter spoons, whole eggs (never "1.75 eggs"), kg and l for big batches; per ingredient "scales", "scales less" (salt, spices, yeast) or "fixed" (one bay leaf).
- **Metric or imperial** display (oz, lb, fl oz, US cups); recipes are stored in metric.
- **Cooking mode:** one step per screen in large type, progress, scaled ingredients one tap away, screen kept awake, step timers that keep running across steps and vibrate when done.

### Nutrition and diets

- **Macros per portion** or for the whole recipe: kcal, protein, carbs, fat on the card; sugar, fibre, saturated fat and salt one tap deeper. Shows how many ingredients had data and why the others were left out.
- Data from two open European databases: **BLS 4.0** (Max Rubner-Institut, Dec 2025) and **CIQUAL 2020** (ANSES), both CC BY 4.0. 330 of 345 ingredients covered; the reviewable mapping is in `src/db/seed/nutrition/mapping.csv`, see [scripts/nutrition/README.md](scripts/nutrition/README.md).
- **Diets** worked out from the ingredients: vegetarian, vegan, pescatarian, carnivore, keto, low carb, sugar-free, low sugar, gluten-free, lactose-free, high protein. Rules are data (editable thresholds), EU claim limits where they exist; every verdict has reasons ("contains guanciale") and missing data gives "not sure", never a guess.
- **EU 14 allergens** per recipe.
- Optional **estimated WW points** (SmartPoints formula), switched on in Settings, clearly labelled as an estimate.

### Settings and safety

- Language: system, Deutsch, English, Italiano.
- Units, WW points.
- **Backup and restore:** one ZIP with all recipes, own entries and photos, shared to Drive or Files; restore replaces the archive in one transaction (all or nothing).
- About and data sources.

## Planned

See [docs/PLAN.md](docs/PLAN.md) for details, acceptance criteria and open decisions.

- **Smart entry (Phase 3b):** typing "creme brulee" offers "Crème brûlée" and prefills cuisine, course, difficulty, origin and times, each visibly marked as a suggestion; dish dictionary offline, Wikidata and Wikimedia Commons photos online, TheMealDB to start from a known recipe.
- **Import (Phase 3):** website URL (schema.org first, AI fallback), PDF, DOCX, and photos or scans of handwritten recipes, including several pages as one recipe, with a clarification questionnaire for unclear parts and the original kept next to the draft. Share into the app from the browser, WhatsApp or Files.
- **AI enrichment (Phase 4):** recognise a dish from a photo, optimise the method with food-safety checks, diet variants (e.g. keto lasagna), dish families (börek, burek) with disputed origins stated openly.
- **Inventory (Phase 5)** with photo recognition and barcodes; **cook planning and shopping lists (Phase 6)**; **export** as WhatsApp text, PDF and DOCX **(Phase 7)**; **in-store shopping mode, own prices and price history (Phase 8)**; **Discover and the culinary atlas screen (Phase 9)**; **sync and release (Phase 10)**.

## Run it

```bash
npm install
npm run dev        # then scan the QR code with Expo Go on Android
```

Web is best effort for now (local SQLite in the browser needs extra setup).

## Checks

```bash
npm run lint       # includes the "no hardcoded UI strings" rule
npm run typecheck
npm run format:check
npm test           # unit tests for repositories, scaling, nutrition, diets, backup, screens
```

## Structure

- `app/` screens (Expo Router): tabs (recipes, settings), recipe detail, edit, new, cooking mode
- `src/db/` SQLite schema, migrations (`drizzle-kit`), seed data (ingredients, terms, places, themes, diets, nutrition), repositories, backup
- `src/features/` recipes, atlas, scaling, nutrition, diets, photos, cooking, backup, preferences
- `src/components/` shared UI (`StableTextInput` avoids the Android cursor jump in text fields)
- `src/i18n/` i18next setup, `locales/{de,en,it}/{common,recipes,atlas}.json`
- `src/theme/` colour tokens, light and dark theme (React Native Paper)
- `scripts/nutrition/` how the nutrition values are built from BLS and CIQUAL
- `patches/` a one-line fix for `react-native-draggable-flatlist` on the new architecture

## Data sources and licences

- Nutrition values: Max Rubner-Institut (2025), Bundeslebensmittelschlüssel (BLS) 4.0, and ANSES (2020), CIQUAL French food composition table; both CC BY 4.0.
- Ingredient, term, place and theme dictionaries: written for this project.
