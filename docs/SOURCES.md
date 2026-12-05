# Online sources for smart entry: review before anything goes online

Phase 3b levels 3 to 6 (docs/PLAN.md 6.10) use services on the internet. Nothing of this
is built yet. This page lists each source, its license and terms as checked on
2026-12-05, exactly what the app would send, and the decisions that are needed first.
Not legal advice.

## Summary

| Level | Source                        | License of what we keep                              | What leaves the phone                | Key or account   | Open point                   |
| ----- | ----------------------------- | ---------------------------------------------------- | ------------------------------------ | ---------------- | ---------------------------- |
| 3     | Wikidata                      | Data CC0 1.0 (public domain)                         | The typed dish name, nothing else    | None             | User-Agent contact (Q1), D12 |
| 4     | Wikimedia Commons             | Per file: mostly CC BY, CC BY-SA, some public domain | File names found on Wikidata         | None             | Attribution display (Q2)     |
| 5     | TheMealDB                     | No stated terms for data or images on the API page   | A search word or a meal id           | Test key "1"     | D13, terms page (Q3)         |
| 6     | AI via Supabase Edge Function | Our own drafts                                       | Dish name and the fields still empty | Server side only | Phase 3 backend first        |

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
  `license_url`, `author` (HTML stripped), `source_url` (the file page). The
  `imageinfo` API returns these as `extmetadata`; the exact field names
  (`LicenseShortName`, `LicenseUrl`, `Artist`, `AttributionRequired`) must be confirmed
  against a live response before coding. Source: https://www.mediawiki.org/wiki/API:Imageinfo
- **Shown to the user:** author and license under the photo in the viewer, and in PDF,
  DOCX and WhatsApp exports. Photos are offered, never added automatically.

## 5. TheMealDB ("start from a known recipe", F56)

- **Terms on the API page:** the test key "1" is for development or educational use;
  releasing publicly on an app store requires becoming a supporter (price not stated
  on the page). Source: https://www.themealdb.com/api.php
- **Not answered there:** whether recipes and images may be stored in a personal archive.
  The site's terms page (`/terms_of_use.php`) has not been read yet.
- **What is sent:** a search word or a meal id. Nothing about the user.
- **Use in the app:** only as a draft that goes through the Phase 3 review screen, never
  as silent prefill; source URL kept with the recipe.

## 6. AI fallback

Runs only through the Phase 3 Supabase Edge Function (no API key in the app), returns a
draft validated with Zod, shown with confidence badges. Sends the dish name and which
fields are still empty. Waits for the Phase 3 backend; nothing to decide here now.

## Decisions needed before building

1. **D12, Wikidata and Commons on by default?** The plan proposes: on, with a one-time
   notice and a switch in Settings. Only the typed dish name leaves the phone.
2. **Q1, contact in the User-Agent:** Wikimedia asks for a way to reach the operator.
   Options: the GitHub repository URL, or an email address you choose. Without one the
   requests are refused.
3. **Q2, attribution display:** author and license as a small line under suggested photos
   in the viewer and exports. Agree?
4. **D13 and Q3, TheMealDB:** the test key covers development only. Options: (a) keep it
   to development builds, (b) become a supporter before daily use, (c) skip TheMealDB.
   Read their terms page before (b).
5. **D14, AI step illustrations:** the plan's default is no.

Once these are answered, the build order is: photo attribution fields (offline schema
change), then Wikidata lookup behind the switch, then Commons photo suggestions, then
TheMealDB if chosen.
