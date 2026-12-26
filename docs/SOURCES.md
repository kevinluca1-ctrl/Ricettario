# Data sources and their licences

Everything the app takes from outside: what it is, its licence, and exactly what leaves the phone.
Terms were read on the dates given; read them again before a public release. Not legal advice.
What users see about this is in the app under Settings, Privacy, and in `docs/PRIVACY.md`.

## Summary

| Source                           | Used for                             | Licence of what we keep                       | What is sent                      |
| -------------------------------- | ------------------------------------ | --------------------------------------------- | --------------------------------- |
| BLS 4.0, CIQUAL 2020             | Nutrition per 100 g, part of the app | CC BY 4.0 (`scripts/nutrition/README.md`)     | Nothing                           |
| USDA FoodData Central, SR Legacy | Nutrition of further ingredients     | Public domain (CC0 1.0)                       | Nothing                           |
| Wikidata                         | Dish names, country, picture name    | CC0 1.0                                       | The typed dish name               |
| Wikimedia Commons                | Photos                               | Per file: public domain, CC0, CC BY, CC BY-SA | File names, search words          |
| Openverse                        | Photos when Commons has too few      | Per file, as above                            | Search words                      |
| TheMealDB                        | Complete recipes to start from       | Terms of the site, named as source            | A search word or a meal id        |
| Open Food Facts                  | Products behind a barcode            | Open Database License                         | The barcode, region, language     |
| Recipe websites                  | Import of a page the user chooses    | The author's; for the personal archive        | A normal page request             |
| Cloudflare Workers AI, Anthropic | AI features                          | Our own drafts                                | What the feature needs, see below |
| Public season calendars          | Months in Discover, part of the app  | Facts only                                    | Nothing                           |
| Unsplash, Oleo Script, CLDR      | Welcome photos, logo, country names  | See the last two sections                     | Nothing                           |

## 3. Wikidata

- **License:** structured data is released under Creative Commons Zero (CC0 1.0), so labels,
  aliases, country of origin and "subclass of" can be stored in the archive without
  attribution. Source: https://www.wikidata.org/wiki/Wikidata:Licensing
- **What is sent:** one search request with the dish name as typed (for example
  "culurgiones") and the UI language, then one request for the chosen item's
  properties. No recipe text, no ingredients, no account, no device id.
- **Rules for clients:** Wikimedia requires a descriptive User-Agent with a way to contact
  the operator, for example `Ricettario/0.1 (<contact>)`. Requests with a missing or
  generic User-Agent are refused with HTTP 403. Source:
  https://foundation.wikimedia.org/wiki/Policy:User-Agent_policy
- **Caching:** answers are stored locally per dish name, so a name is looked up once.
- **Offline:** skipped silently; the dictionary and the archive still work.

## 4. Wikimedia Commons (cover photo suggestions)

- **License:** set per file by its author. Most are CC BY or CC BY-SA, some public
  domain. A reuser must credit the author when the license requires it, name the
  license (and link it when required) and respect ShareAlike. Source:
  https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia
- **What is sent:** the file name from the Wikidata item (property "image"), to read the
  file's license and author and to download a thumbnail. Nothing about the user.
- **What we store with the photo:** `source` = wikimedia, `license` (short name),
  `license_url`, `author` (HTML stripped), `source_url` (the file page). They come
  from the `extmetadata` of the `imageinfo` API. Source: https://www.mediawiki.org/wiki/API:Imageinfo
- **Shown to the user:** author and license under the photo in the viewer, and in PDF,
  DOCX and WhatsApp exports. Photos are offered, never added automatically.
- **Built (3b.7, 2026-12-07):** fields confirmed on live answers: `LicenseShortName`,
  `LicenseUrl`, `Artist` (may be HTML), `AttributionRequired`, `Restrictions`. Offered
  only for public domain, CC0, CC BY and CC BY-SA without restrictions, as JPEG, PNG or
  WebP. The image file comes from the recipe's Wikidata item (`wbgetclaims`, P18). The
  preview loads the image from upload.wikimedia.org with the same User-Agent.

## 5. TheMealDB ("start from a known recipe", F56)

- **Terms on the API page:** the test key "1" is for development or educational use;
  releasing publicly on an app store requires becoming a supporter (price not stated
  on the page). Source: https://www.themealdb.com/api.php
- **Terms page (read 2026-12-07, dated 2025-07-01):** content returned by the official API
  may be copied and modified; the website itself may not be scraped; copyright notices
  stay. Storing results locally is not forbidden, and no retention limit is stated.
  Paid use asks to name TheMealDB as the data source and link back where appropriate.
  The supporter key is a one-off lifetime payment via PayPal (price not on the pages,
  refunds within 14 days); publishing on an app store needs it. Images: mostly user-made
  artwork; a per-image Creative Commons flag (`strCreativeCommons`) says whether it is CC.
  Loading vs. storing images is not addressed. https://www.themealdb.com/terms_of_use.php
- **For the app:** recipes keep "TheMealDB" plus the meal URL as source; images are saved
  only with their license flag, otherwise the recipe is imported without the photo.
- **What is sent:** a search word or a meal id. Nothing about the user.
- **Use in the app:** only as a draft that goes through the import review, never
  as silent prefill; source URL kept with the recipe.

## 6. AI

Every AI call goes through the one Supabase Edge Function (ADR-0002); there is no key in the app. What
each kind of call sends is listed in `docs/SUPABASE.md`. Answers are drafts, checked with Zod.

## Decisions (2026-12-07)

1. **D12:** Wikidata and Commons are on by default, with a one-time notice and a switch in Settings.
2. **Q1:** the User-Agent names the GitHub repository as contact:
   `Ricettario/<version> (https://github.com/kevinluca1-ctrl/Ricettario)`. No email.
3. **Q2:** suggested photos show author and licence under the photo in the viewer and in PDF, Word and
   text exports.
4. **D13 and Q3:** the TheMealDB supporter key is used; it is a secret of the function. The test key "1"
   is for development only.
5. **D14:** AI step images are allowed, always labelled (`source = ai_illustration`) and never shown as
   real photos (ADR-0011, ADR-0017).

## Browse web photos (Wikimedia Commons, then Openverse)

Source of the third photo option "Browse web". Only the recipe title (as search words, some with "food") is sent, and only when online suggestions are on. Results are limited to public domain, CC0, CC BY and CC BY-SA, https only. A photo is downloaded only after a tap and saved with license, author and source link. Google image search is not used: its results carry no reliable license.

- **Wikimedia Commons** is asked first (`commons.wikimedia.org/w/api.php`, no key). It refuses bursts (429) and sometimes says "too busy" with status 200 and an `error` field, so searches run one after the other and stop at 12 photos. When the search is refused, files are listed by name (`allimages`, which does not use the search engine) and the search is tried once more after a pause.
- **Openverse** (`https://api.openverse.org/v1/images/`, no key) is asked once, only when Commons has fewer than 12. Without an account it allows 10 searches a day (seen on 2026-12-22, header `x-ratelimit-limit-anon_search`); the app used up to 5 per opened dialog before, which took the feature down.
- Full results (12 or more) are kept per title for 90 days in `online_lookups`, so opening the dialog again asks nobody.

## Open Food Facts (barcode scan)

Source of the product behind a scanned barcode. API: `https://world.openfoodfacts.org/api/v2/product/<gtin>.json`, no key, open data under the ODbL (attribution shown in Settings, About). Only the barcode, a region country code and the UI language are sent; no account, no email, a generic client name. The answer is a draft the user confirms, and it is stored locally in `barcode_products` so the next scan of the same code needs no network. The region setting only changes which names are preferred. See ADR-0012.

## Season calendars (Discover)

Only the months are used (facts), no text and no pictures. Foods that a calendar lists all year are
left out. Read on 2026-12-22, except Germany and Italy (compiled for Phase 9 by hand, usual open-air
months). Nothing is asked while the app runs.

| Country        | Source                                                                                                                                                        | Counts                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Austria        | ORF and Mutter Erde, data by Die Umweltberatung: https://extra.orf.at/rezepte/schmeckt-perfekt/lebensmittel-saisonkalender100.pdf                             | Fresh harvest only                   |
| Switzerland    | WWF Schweiz: https://www.wwf.ch/sites/default/files/doc-2017-08/2014-01-saisontabelle.pdf                                                                     | Stored goods too                     |
| United Kingdom | Vegetarian Society: https://vegsoc.org/blog/seasonal-uk-grown-produce/                                                                                        | Stored goods too                     |
| France         | Evous: https://www.evous.fr/Nature/Legumes-de-saison-en-France-calendrier-mois-annee-1194249/ and the page for fruit                                          | Stored goods too                     |
| Spain          | Enterat, citing the Ministry of Agriculture: https://www.enterat.com/salud/frutas-verduras-temporada-espana.php; compared with the market vendors of Alicante | Greenhouses too                      |
| Greece         | National Technical University of Athens, page by D. Mourmouras: https://www.physics.ntua.gr/~mourmouras/trofes/epoxika.pdf                                    | Usual harvest                        |
| Netherlands    | Greenpeace: https://www.greenpeace.org/static/planet4-netherlands-stateless/2024/10/e7090572-seizoensgids-greenpeace.pdf                                      | Stored goods too                     |
| Poland         | None found: one source covers June to August only, another is an unreadable picture                                                                           | Not offered; the app shows Germany's |

## Free AI providers (read 2026-12-21, from the providers' own pages)

Every claim below was checked on the provider's own page. Read them again before a public release.

- **Google AI Studio, free tier:** not used. The Gemini API terms allow only Paid Services
  for API clients made available to users in the EEA, Switzerland or the UK; unpaid use lets
  Google improve its products with the prompts, with human review.
- **Cloudflare Workers AI:** chosen first. 10,000 Neurons per day free, reset 00:00 UTC; the
  data-usage page says Customer Content is not used to train models. Text, vision (Mistral
  Small 3.1) and image (FLUX.2 klein 4B, before 2026-12-22 FLUX.1 schnell) models. Model licences to be checked per model before
  use; Llama 3.2 Vision is not used because its licence excludes EU-based users.
- **Not used:** OpenRouter free models (50 calls a day), Z.ai (servers in China), NVIDIA NIM
  (prototyping only), Stability and Leonardo (small or one-time allowances), Hugging Face
  (pay-as-you-go credits).

## Photos and font in the app

- **Welcome screen and tour:** 15 photos from Unsplash in `assets/welcome/`, scaled to 400x500.
  The Unsplash License (https://unsplash.com/license, read 2026-12-22) allows free use without
  naming the author, but not selling the photos or building a competing photo service. The
  README screenshots show the same photos.
- **Logo:** drawn from Oleo Script, SIL Open Font License; the licence text is in
  `assets/brand/OleoScript-OFL.txt`. The font itself is not in the app.

## Country names

`src/lib/countryNames.ts` is generated from the Unicode CLDR names that ship with Node (Unicode
License v3, free to use with the licence notice). Nothing is requested online.
