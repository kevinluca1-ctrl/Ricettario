<div align="center">

<img src="assets/brand/ricettario-wordmark-auto.svg" alt="Ricettario" width="420" />

### Your kitchen, in one book

Collect recipes, cook step by step and always know what is at home.<br />
A recipe archive, pantry and culinary atlas for Android, in German, English and Italian.

[![CI](https://github.com/kevinluca1-ctrl/Ricettario/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/kevinluca1-ctrl/Ricettario/actions/workflows/ci.yml)
![Android](https://img.shields.io/badge/Android-A8472E?style=flat-square&logo=android&logoColor=white)
![Expo SDK 58](https://img.shields.io/badge/Expo-SDK_58-13100E?style=flat-square&logo=expo&logoColor=white)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Offline first](https://img.shields.io/badge/offline-first-5E6B3A?style=flat-square)
![Languages](https://img.shields.io/badge/DE_%C2%B7_EN_%C2%B7_IT-A8472E?style=flat-square)

[Features](#features) · [How it works](#how-it-works) · [Get started](#get-started) · [Privacy](#privacy) · [Roadmap](#roadmap) · [Documentation](#documentation)

<br />

<img src="docs/screenshots/welcome.webp" alt="Welcome screen with moving recipe photos behind the logo" width="24%" />
<img src="docs/screenshots/recipes.webp" alt="Recipe overview with photo cards" width="24%" />
<img src="docs/screenshots/recipe.webp" alt="Recipe page of a Pizza Margherita" width="24%" />
<img src="docs/screenshots/dictated.webp" alt="A told recipe: what was said, and what the AI added, coloured and unticked" width="24%" />

</div>

## At a glance

|                                |                                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------------ |
| 📖 **Every recipe, one place** | Type it, tell it, paste a link, photograph a handwritten page, or let the AI write a first draft |
| 👩‍🍳 **Made for the stove**      | One step per screen, timers, scaled amounts, and a display that stays on                         |
| 🥕 **A pantry that thinks**    | Barcodes, receipts and expiry dates; the app knows what you can cook tonight                     |
| 🌍 **Three languages**         | The app and your recipes in German, English and Italian                                          |
| 🔒 **Yours**                   | Everything lives on the phone and works offline. No account needed for recipes, pantry or lists  |

## Features

### Recipes

<table>
<tr>
<td width="62%" valign="top">

**One start for every new recipe**

- **Only have a name?** The AI writes a full draft with grouped ingredients, steps and times, or you look the dish up in TheMealDB.
- **Have the recipe already?** Paste a link or text, or read photos, handwritten pages, PDF and Word files. Several pages become one recipe, and up to ten recipes can be read in one go.
- **Coming from another app?** Bring your recipes along from its export file; the screen names the kinds it can read.
- **As a variant or a translation:** the same ways also fill a variant or a translation of a recipe you already have.
- **Share into the app** from the browser, the gallery or your files.
- **Recognize a dish from a photo** and start from there.
- **Write it yourself** with suggestions from 709 known dishes from all over the world, your own habits and Wikidata.

**Everything a recipe needs**

- Ingredients with groups, preparations, optional lines and alternatives, matched to 907 known ingredients
- Steps with temperature, time, timer and their own photos, also taken over from recipe websites that offer them
- Cuisine, course, tags, difficulty, an optional spice level from 1 (mild) to 5 (brutal), times, yield, how much one serving is, special equipment, notes and source
- Photos from the camera, the gallery or free web collections, with a crop you can always undo
- Large photos or a compact list on the overview, whichever you like better
- Variants as linked recipes side by side at the top of the page; any of them can become the main recipe

</td>
<td width="38%" align="center" valign="top">
<img src="docs/screenshots/new-recipe.webp" alt="New recipe screen with all ways to start" width="260" />
</td>
</tr>
</table>

### Just say it

<table>
<tr>
<td width="38%" align="center" valign="top">
<img src="docs/screenshots/dictated.webp" alt="Review of a told recipe with your own words under each value" width="260" />
</td>
<td width="62%" valign="top">

**Tell a recipe** the way you would explain it to a friend. The AI fills in the fields, and you see two things kept apart:

- **What you said,** with your own words quoted under each value
- **What the AI added,** coloured and unticked. It only goes into the recipe if you tick it: one by one, by section, or all at once

**Read out your pantry.** Stand in front of the shelf and say what is there: "Fridge: two litres of milk until Friday, basement freezer: a kilo of peas." Foods, amounts, dates and places are sorted for you. What you did not say stays empty.

The app itself checks your words against each value, so the AI cannot pass off a guess as something you said. Speech is recognized on the phone where Android has the language installed. Otherwise the app asks before it uses the phone's speech service.

</td>
</tr>
</table>

### Search and filters

- Search in any of the three languages, typos included, across titles, ingredients and even settings
- Type the way you think: "vegan italian" or "under 30 min" turns into filters
- Filter by cuisine, course, tag, spice level, origin, theme, diet, nutrition per portion, time, or what is at home
- Cannot decide? The dice pick a recipe

### Cooking

<table>
<tr>
<td width="38%" align="center" valign="top">
<img src="docs/screenshots/cooking.webp" alt="Cooking mode with a step and its timer" width="260" />
</td>
<td width="62%" valign="top">

- **Cooking mode:** one step at a time in large type, with photos and the ingredient list one tap away
- **Ingredients stand out** in the text of every step
- **Two names per dish:** the original and the one in your language, you choose which is large
- **Timers** start from the step and keep running while you move on
- **Servings stepper** with kitchen sense: whole eggs, quarter spoons, and salt that does not simply double
- **Metric or imperial**, switched in the settings
- **The screen stays on** while you cook

</td>
</tr>
</table>

### Nutrition and diets

<table>
<tr>
<td width="62%" valign="top">

- **Per portion or for the whole recipe:** calories, protein, carbs and fat; sugar, fibre, saturated fat and salt one tap deeper
- **Real food data** from open databases (BLS 4.0 and CIQUAL 2020 from Europe, FoodData Central for ingredients from further away), and an honest note when an ingredient has none
- **Eleven diets** worked out from the ingredients: vegetarian, vegan, pescatarian, carnivore, keto, low carb, sugar-free, low sugar, gluten-free, lactose-free and high protein. "Why?" names the reason
- **The 14 EU allergens**
- **Your diet profile** filters recipes and ideas for you
- Optional estimate of WW points

> Diet and allergen results are a help, not medical advice. Always check the packaging.

</td>
<td width="38%" align="center" valign="top">
<img src="docs/screenshots/nutrition.webp" alt="Nutrition, diets and allergens of a recipe" width="260" />
</td>
</tr>
</table>

### Pantry and shopping

<table>
<tr>
<td width="50%" align="center" valign="top">
<img src="docs/screenshots/pantry.webp" alt="Pantry with expiry dates" width="260" />
</td>
<td width="50%" align="center" valign="top">
<img src="docs/screenshots/shopping.webp" alt="Shopping list with aisles and running total" width="260" />
</td>
</tr>
<tr>
<td valign="top">

**At home**

- Fridge, freezer and pantry, with what to use soon at the top
- Read out what is there, and amounts, dates and places are sorted for you
- Scan a barcode from any country and the product is filled in
- Photograph a shelf and confirm what the AI sees
- After cooking, take the used amounts out of stock
- The pantry check shows what is missing and suggests swaps you have

</td>
<td valign="top">

**To buy**

- Send missing ingredients from a recipe to the list
- Sorted by aisle, for the shop you are in
- Read a receipt: food and prices go to the pantry
- Compare prices between shops and see what a recipe costs
- Household items if you want them, kept in their own section
- Your own shops next to the ready-made list of German and Italian chains

</td>
</tr>
</table>

<table>
<tr>
<td width="62%" valign="top">

**More than one kitchen**

- As many homes as you have, each with its own stock and shopping list
- Storage places with a spot: the freezer in the basement, the shelf in the garage
- The pantry check and "what can I cook" follow the home you are in, or look at all of them

**A place for you**

- An optional profile with photo, origin and favourite cuisines, stored on the phone only
- Your ten best recipes, in your own order

**Many things at once**

- Press and hold to select recipes, stock, list items or photos, then share, move or delete them together
- What you delete waits in the recycle bin for 30 days and comes back complete, with photos and translations

</td>
<td width="38%" align="center" valign="top">
<img src="docs/screenshots/homes.webp" alt="Two homes with their storage places, one freezer in the basement" width="260" />
</td>
</tr>
</table>

### Discover and the culinary atlas

<table>
<tr>
<td width="38%" align="center" valign="top">
<img src="docs/screenshots/discover.webp" alt="Discover tab with ideas for tonight" width="260" />
</td>
<td width="62%" valign="top">

- **What can I cook tonight?** Your recipes and known dishes, ranked by what is at home
- **What is in season** in nine European countries, starting with yours
- **Collections** by cuisine, season, food and time, different ones every week. Pin the ones you like and make your own
- **Arrange it:** choose which sections you see and in which order
- **334 places** from countries down to towns, with Sardinia in special detail: 24 historic subregions and Sardinian names such as _Gaddura_ and _Casteddu_
- **102 tags in eight groups:** occasions, feasts, seasons, ways of cooking, traditions and more, plus your own
- **Dish families:** how a dish travels and changes, with disputed origins stated openly
- **Good to know:** the story behind a dish, one tap below the recipe

</td>
</tr>
</table>

### AI, as a helper

You see and confirm what the AI suggests before it goes into a recipe. The one exception is the translated names of your own ingredients and tags, which are added automatically, marked as AI and editable.

| The AI can                        | What stays with you or the app's own code                                                    |
| --------------------------------- | -------------------------------------------------------------------------------------------- |
| Read links, scans, PDFs, receipts | You review the draft and answer questions about it                                           |
| Write a full draft from a name    | You keep, change or drop it                                                                  |
| Write down what you dictate       | The app checks what you really said; you approve every addition                              |
| Improve the method                | You choose the steps, and whether to save a variant or overwrite; the app checks food safety |
| Make a diet variant               | The app checks the diet itself; the original stays                                           |
| Translate a recipe                | Amounts and times stay as they were                                                          |
| Make an image for a step          | Labelled as an AI image, and kept only if you want it                                        |

Scaling, units, nutrition, diets and costs always come from tested code, never from a model.

### Share and keep safe

- **Share** as text for WhatsApp, as a PDF in three looks for printing or for the phone, or as a Word file, with or without step pictures, in any language the recipe has. A preview shows how it will look
- **Automatic backup** into a file you choose, for example in Google Drive, checked after every run
- **Manual backup and restore** as one ZIP with recipes and photos
- **A guide that takes you by the hand** in the real app, one small example per chapter, with chapters of their own for the AI
- **A "?" on every important screen** that explains it in three lines
- **Guided tour** through all features in twelve short steps, available again in the settings
- **What is new** with pictures once after every update, and in the settings whenever you like
- **Light and dark** look, large text and screen reader support

## How it works

```mermaid
flowchart LR
  subgraph phone["On the phone"]
    UI["Screens<br/>Expo Router, Paper"] --> Logic["Tested logic<br/>scaling, nutrition, diets, costs"]
    UI --> DB[("SQLite<br/>source of truth")]
    Logic --> DB
  end
  UI -- "only when you use AI" --> Edge["Supabase Edge Function<br/>keys and limits"]
  Edge --> CF["Cloudflare Workers AI"]
  Edge --> Claude["Anthropic Claude"]
  Edge --> MealDB["TheMealDB"]
  UI -- "lookups" --> Open["Open Food Facts, Wikidata,<br/>Wikimedia Commons, Openverse"]
```

- **Offline first.** The local database is the source of truth. The network only adds to it.
- **No keys in the app.** Every AI call goes through one Edge Function that checks the user and the daily limits.
- **Drafts, checked twice.** AI answers are validated with Zod, then reviewed by you.

| Area     | Built with                                                           |
| -------- | -------------------------------------------------------------------- |
| App      | Expo SDK 58, React Native 0.88, Expo Router, React Compiler          |
| Look     | React Native Paper (Material 3), Reanimated, Gesture Handler         |
| Data     | SQLite with Drizzle ORM, Zod                                         |
| Language | i18next, with a lint rule against hardcoded texts                    |
| Backend  | Supabase (sign-in by email and one Edge Function)                    |
| Quality  | Jest, React Native Testing Library, Maestro flows, speed budgets, CI |

## Install and update

**You need** an Android phone (Android 7 or newer). Every version is a file under [Releases](https://github.com/kevinluca1-ctrl/Ricettario/releases).

1. Open the latest release on the phone and download the file that ends in `.apk`.
2. Open it. The first time, Android asks whether the browser may install apps: allow it for this one.
3. Later, the app tells you when there is a new version and installs it for you (Settings, About the app). Your recipes stay.

**With [Obtainium](https://github.com/ImranR98/Obtainium):** choose "Add App", paste `https://github.com/kevinluca1-ctrl/Ricettario` and add it. Obtainium then follows the releases. You can switch off the search in the app itself.

Before a big update, make a backup (Settings, Back up and restore). It costs a minute and also works for moving to a new phone.

## Get started

You need Node.js, and for the full app an Android phone with a development build.

```bash
npm ci
npm run dev
```

The camera scanner, sharing into the app and some other native parts need the development build, made with EAS:

```bash
npx eas-cli build --profile development --platform android
```

To look at the app in a browser (local use, for design checks):

```bash
node scripts/web-preview.mjs
```

**Optional: AI and sign-in.** Without a backend the app runs with everything except the AI features and TheMealDB. To connect your own Supabase project, set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` (the publishable key) and follow [docs/SUPABASE.md](docs/SUPABASE.md). The AI is open only to accounts you approve there; TheMealDB to everybody who signs in. Provider keys belong in the Supabase secrets, never in the app.

### Checks

```bash
npm run lint
npm run typecheck
npm run format:check
npm test
npm run bench
```

### Project layout

| Folder                  | Content                                                            |
| ----------------------- | ------------------------------------------------------------------ |
| `app/`                  | Screens (Expo Router)                                              |
| `src/features/`         | One folder per feature: recipes, pantry, scaling, diets, and so on |
| `src/db/`               | Schema, migrations, dictionaries, repositories                     |
| `src/ui/`, `src/theme/` | Shared building blocks, colours and spacing                        |
| `src/i18n/locales/`     | All texts in German, English and Italian                           |
| `supabase/`             | The Edge Function and its tables                                   |
| `.maestro/`             | Flows that drive the app on a device                               |

## Privacy

Recipes, photos, stock and prices stay on the phone. Something is sent only when a feature needs it, such as an AI request, a barcode lookup or a dish name for suggestions. The app has a page that lists every case, and so does [docs/PRIVACY.md](docs/PRIVACY.md).

## Roadmap

In active development for private use, and not in the Play Store.

|                     |                                                                    |
| ------------------- | ------------------------------------------------------------------ |
| ✅ **Built**        | Everything described above                                         |
| 📝 **Planned next** | Suggestions from the app                                           |
| 💭 **Later**        | Syncing between devices                                            |
| 💭 **Much later**   | Groups for family and friends to share recipes, private by default |

Details: [docs/PLAN.md](docs/PLAN.md) and [docs/STATUS.md](docs/STATUS.md).

## Documentation

| Document                               | About                                  |
| -------------------------------------- | -------------------------------------- |
| [PLAN](docs/PLAN.md)                   | Product plan, features and phases      |
| [STATUS](docs/STATUS.md)               | Where the work stands                  |
| [AUDIT](docs/AUDIT.md)                 | Checks to run on the phone             |
| [ENGINEERING](docs/ENGINEERING.md)     | How it is built, and the speed budgets |
| [Decision records](docs/adr/README.md) | Why things are the way they are        |
| [RELEASING](docs/RELEASING.md)         | How a new version gets to the phones   |
| [SUPABASE](docs/SUPABASE.md)           | Backend setup, AI modes and costs      |
| [SOURCES](docs/SOURCES.md)             | Data sources and their licences        |
| [PRIVACY](docs/PRIVACY.md)             | What leaves the phone, and when        |
| [SECURITY](SECURITY.md)                | How to report a hole, privately        |
| [CONTEXT](CONTEXT.md)                  | The words used in the project          |

## Credits

- **Nutrition values:** Max Rubner-Institut (2025), Bundeslebensmittelschlüssel (BLS) 4.0, and ANSES (2020), CIQUAL French food composition table, both CC BY 4.0; U.S. Department of Agriculture, Agricultural Research Service, [FoodData Central](https://fdc.nal.usda.gov/), SR Legacy (2018), public domain
- **Products:** Open Food Facts, Open Database License
- **Recipes to look up:** TheMealDB
- **Dish names and web photos:** Wikidata, Wikimedia Commons and Openverse. Every saved web photo keeps its author and licence
- **Photos on the welcome screen and in the screenshots:** Unsplash
- **Logo:** based on Oleo Script, SIL Open Font License

<div align="center">
<br />

❤️

**For my mother Sabrina**<br />
I vibe-coded this app with love for her.

</div>
