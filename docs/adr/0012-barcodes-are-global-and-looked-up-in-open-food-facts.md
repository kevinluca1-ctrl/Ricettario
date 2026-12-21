# Barcodes are global and are looked up in Open Food Facts

Status: Accepted. Date: 2026-12-21.

## Context

The owner wants to scan barcodes from any country and asked whether the user has to choose a
region first, with the EU or Germany preselected. A barcode on food is a GTIN (EAN-13, EAN-8,
UPC-A, UPC-E). GTINs are unique worldwide: the first digits only name the national GS1 office
that issued the number to the brand (Germany 400 to 440, Italy 800 to 839, USA and Canada 000 to
139, and so on). That is the place of registration, not of production, and it is not a region
the user has to pick for the code to be unambiguous.

## Decision

- The code is validated (check digit) and normalised: a UPC-A is stored as the 13 digit EAN with a
  leading zero, so one product has one key. The camera and a typed number go through the same
  path.
- The product is looked up in Open Food Facts (open data, ODbL, no key, one GET with the
  barcode and nothing else). The answer is a draft; the user confirms name, food, pack, price,
  store and place. Nothing is saved before the tap.
- The app keeps what it learned in `barcode_products` (also in the backup), so a scanned code
  is answered at once and offline the next time. What the user typed is never overwritten by the
  database. A code the database does not know is typed once.
- A region setting exists, with Germany preselected (the user's market, and the entity that
  issues numbers there; the EU issues none). It is only a preference for which product names
  and language the database returns (`cc`, `lc`). It never restricts which codes can be
  scanned. Other clusters: EU, rest of Europe, North America, Latin America, Asia, Middle East,
  Africa, Oceania.
- The issuing country is shown from the GS1 prefix as information ("Number issued in Italy").
- A guess of the library food is made conservatively from the product name and categories and is
  always shown for confirmation.
- Open Food Facts is named in Settings under "About and sources" (ODbL attribution).

## Consequences

- Scanning needs the network only the first time per code. No account, no key, no AI.
- The lookup shows what the open database has; coverage is good in Europe and thinner for some
  regions. An unknown code costs the user one typed name.
- The camera needs a new development build (expo-camera). A typed number works without it.
