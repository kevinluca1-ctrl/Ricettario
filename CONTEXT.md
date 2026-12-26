# Ricettario glossary

One place for what our words mean. When code, docs, UI copy or a chat use a word from the
"Avoid" lines, fix the word. New terms go in here in the same commit that introduces them.
Decisions behind the rules are in `docs/adr/`.

## Recipes

**Recipe**:
What the user owns and edits. Always stored in local SQLite first; it never depends on a
network call to exist.
_Avoid_: Entry, Item.

**Draft**:
A recipe that is not saved yet: imported, read by the AI, started from a database or typed. It is kept
by itself while the user works, also when the app closes (ADR-0037), and becomes a Recipe only when the
user taps Save. Changes to a Recipe, an unfinished Translation and each recipe of a Batch are Drafts too.
_Avoid_: Preview, Import (an import is the process, a Draft is its result).

**Batch**:
Up to ten recipes collected in one go, by photo or link, that the app reads one after the other and the
user checks one after the other (ADR-0041). In the app: "Several recipes".
_Avoid_: Queue, Bulk import.

**Serving size**:
What one serving is, in the user's own words, such as "about 4 cookies". Only said, never calculated with.
_Avoid_: Yield (what the whole recipe makes, such as "1 tart"), Portion size.

**Variant**:
A new Recipe linked to a parent (regional, dietary or personal). Made by copying the parent
and changing the copy, or imported from any source. The parent is never edited.
_Avoid_: Version (suggests an edit history), Fork.

**Main recipe**:
The recipe of a group that has no parent. The overview shows it, its Variants are folded into it. The
user can hand the role to any Variant (ADR-0030).
_Avoid_: Original, Base version.

**Spice level**:
How hot a Recipe is, 1 to 5: lots of pepper or paprika, some chilli, clearly chilli, habanero,
Carolina Reaper. Set by the user only. Empty means nothing is said, not that the dish is mild.
_Avoid_: Heat (that is the stove), Scoville value.

**Supplied data**:
What the user typed, what the source page or file said, or what an open database holds.
It always outranks a Suggestion for exactly what it covers.
_Avoid_: Real data, Original data.

**Suggestion**:
A value an engine fills in (dictionary, archive habits, Wikidata, AI). It counts like a typed one and has a
green frame until the user changes it (ADR-0038). It only ever fills an empty field.
_Avoid_: Autofill, Prediction.

**Enrichment**:
AI filling the empty fields of a Draft or Recipe (tags, times, origin, local name).
A kind of Suggestion; never replaces Supplied data.
_Avoid_: Auto-complete, Enhancement.

**Translation**:
The words of a Recipe in another language, kept beside the original. Never holds amounts, units,
times or temperatures.
_Avoid_: Language version, Copy.

**Good to know**:
A short text about the dish itself (history, custom), saved with the Recipe. A note is about how
the user cooks it.
_Avoid_: Tip, Learn text (that is the same kind of text in Discover).

## Classification

**Course**:
When or how a dish is served: starter, main course, dessert, side. A short curated list in
the term catalogue. A source's "category" is not a Course: TheMealDB categories such as
Pork, Pasta or Vegan name a main ingredient or a diet, so they become Tags.
_Avoid_: Category (the word means different things per source), Meal type.

**Cuisine**:
A culinary style (Italian, Spanish) from the curated term catalogue.
_Avoid_: Tag, Region (that is a place).

**Tag**:
A word a Recipe is found by: an occasion, a feast, a season, a way of cooking, a tradition. The library
sorts them into eight groups, the user's own come last (ADR-0040). A word from outside is matched to a
Tag by name; otherwise it stays an unplaced hint, never silently created.
_Avoid_: Label, Keyword, Theme (the former second library; only old tables and the online function still
say it).

**Origin**:
The place a dish comes from, as a hierarchy from country down to town. A disputed origin
shows several claims instead of picking a winner.
_Avoid_: Cuisine (a style, not a place), Source (where the Recipe text came from).

**Dish family**:
Soft links between the same dish under different names or places (börek, burek, byrek). Shown
as one "Also known as" line; the detail is one tap deeper.
_Avoid_: Variant (that is a Recipe made from another Recipe).

## Ingredients

**Ingredient**:
One food in the catalogue, with nutrition per 100 g, density and flags.
_Avoid_: Product (that is what a shop sells).

**Own ingredient**:
An Ingredient the app added because the catalogue did not have it. What is in it is unknown.
_Avoid_: Custom ingredient.

**Ingredient line**:
One row of a Recipe: the text as written, with quantity, unit, preparation and the
Ingredient it points at.
_Avoid_: Ingredient name (a name is one spelling of an Ingredient).

**Spelling**:
A clean name that points at an Ingredient: plurals, translations, brand names. A text with
an amount, preparation or brackets is reduced to its clean spelling first. Matching never
guesses by a contained word ("salt" is never "salted butter").
_Avoid_: Synonym, Alias (used in code for the table, see ADR-0008).

## Kitchen

**Profile**:
What the user says about themselves: photo, name, countries, languages, favourite cuisines. One per
phone, never sent anywhere. Diet and allergens are settings and are only shown there.
_Avoid_: Account (that is the optional sign-in).

**Collection**:
Dishes and recipes that fit one rule (cuisine, season or feast, food, time). Nobody keeps a list.
_Avoid_: Category, Folder.

**My collection**:
A Collection the user made, by rule or from recipes picked by hand.
_Avoid_: List (that is shopping), Favorites.

**Pinned**:
A Collection that always stands on Discover. The opposite is hidden: never suggested there.

**Season calendar**:
The usual months of foods in one country, from the source named in docs/SOURCES.md.
_Avoid_: Season (a Tag such as winter).

**Top 10**:
Up to ten Recipes in the user's own order, in the Profile. The star marks favourites without limit
and without order.
_Avoid_: Favourites.

**Home**:
A flat or house with its own storage places, stock and shopping list. The pantry shows one Home or
all of them.
_Avoid_: Household (means non-food items in the app).

**Storage place**:
A fridge, freezer, pantry or spice shelf of a Home, with an optional name and Spot.
_Avoid_: Location (in code the kind of a Storage place).

**Spot**:
Where in the Home a Storage place stands, such as "Basement".
_Avoid_: Room, Place.

**Recycle bin**:
Where everything deleted stays for 30 days, whole, until it is restored or removed.
_Avoid_: Archive, Trash (only in code).

## Help

**Guide**:
The bar that leads through a Chapter in the real app, step by step.
_Avoid_: Tutorial, Tour (the tour is the overview on pictures).

**News**:
What a version brings, shown once after the update with pictures and kept in the settings as a text (ADR-0044).
In the app: "What is new".
_Avoid_: Changelog (that is the file for the release), Tour.

**Chapter**:
One of the first steps the guide leads through, such as the first recipe, with one example. Done when
the thing exists. Either about the basics (the AI keeps quiet) or about the AI. In the app: "task".
_Avoid_: Lesson.

**Mention**:
A place in a step where an ingredient of the recipe is named; shown as a coloured word.
_Avoid_: Tag, Link.

**Name at home**:
What a dish is called where it comes from. The other name is the one in the app's language.
_Avoid_: Subtitle.

**Feedback**:
What an account without AI limits says about the app. The AI makes a short summary without names, the
person reads it, and only then it becomes an entry on the public project page (ADR-0042).
_Avoid_: Report, Ticket, Issue (only in code and on GitHub).

## AI

**Said**:
A dictated value whose words our code found in the transcript.
_Avoid_: Recognized, Confirmed.

**Added**:
A dictated recipe's value that was not Said. Left out until the user ticks it.
_Avoid_: Suggestion (those fill fields and are then marked).

**Mode**:
One kind of request to the single Edge Function (such as read, compose, translate or receipt; the full
list is in `src/features/import/ai/quota.ts`). Each has a cost in the usage limits.
_Avoid_: Endpoint, Function (there is one function).

**Usage cost**:
The weight a Mode adds to the hourly and daily limits. Reading recipes, all other AI modes and TheMealDB
have separate limits (docs/SUPABASE.md).
_Avoid_: Tokens, Credits.

**AI access**:
Whether an account may use the AI. The owner gives it, the server checks it on every call (ADR-0033).
Without it the app says "AI by invitation only"; TheMealDB stays open.
_Avoid_: Premium, Licence, Role.

**AI boundary**:
Everything that talks to a model: the Edge Function, the shared pure logic under
`src/features/import/ai/`, and `aiClient.ts` as the only client. Nothing else in the app
may call the function.
_Avoid_: AI service.

**Provider**:
The service that answers a Mode: Cloudflare Workers AI (free) or Anthropic (paid). The
provider table in the function is the only place that names one (ADR-0010).
_Avoid_: Model (a provider offers several).

**Step illustration**:
An image made by an image model for one step, labelled "AI image, not a real photo" and kept
only on a tap. Never a cover, never contains numbers or text (ADR-0011, ADR-0017).
_Avoid_: Step photo (that is the user's own photo or one from an import).

**Release**:
One numbered version of the whole app (v1.2.3) with its APK on GitHub (ADR-0031).
_Avoid_: Version for anything about a recipe (see Variant).

**Final number**:
A scaled amount, unit conversion, nutrition value, diet verdict, inventory difference or
cost. Always computed by a pure function with tests, never taken from a model.
_Avoid_: AI result (a model result is a Suggestion).
