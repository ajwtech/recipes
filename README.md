# Recipes

Meal-prep dinners with ingredients by weight and estimated nutrition, published with GitHub Pages so recipe importers (schema.org Recipe JSON-LD) can read them.

Add a recipe: put a `data/<slug>.json` file in (copy an existing one), add any new foods to `foods.json` (per 100 g, from USDA FoodData Central or the package label), then run `python3 build.py` and commit everything.

`menu-dates.json` maps dates (America/New_York) to recipe slugs; the build writes `menu.json` for the kitchen display.

## Nutrition labels

Nutrition uses the label of the exact product bought wherever it has been checked, and USDA estimates everywhere else.

- `verified-foods.json` holds one entry per product: brand, product, store, UPC, label serving in grams, per-100 g values, source page, source type (`openfoodfacts`, `retailer`, `brand` or `label photo`), `verified`, and the date checked. The build uses these first, then `foods.json` (USDA).
- Look up a product only when it is new. Never re-check a verified one unless the product or brand changes.
- New lookups go in `labels-raw/*.json` as printed per serving; `python3 tools/merge_labels.py` converts them to per 100 g (blank fields take USDA; a printed 0 takes USDA capped at the label's rounding threshold; `cooked_basis_yield` converts a cooked-weight label to raw).
- Order of sources: Open Food Facts by barcode (`tools/off_lookup.py`, API v2), then the store's or brand's page.
- Anything not verified keeps `scan: true` and goes on that prep day's page as "Scan these": four photos each (package front, ingredients list, Nutrition Facts panel, barcode). A photo makes it `verified`, source `label photo`, marked to submit to Open Food Facts. Nothing is submitted without Adam's yes (`submit_off` stays false until then).
