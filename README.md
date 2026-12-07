# Recipes

Meal-prep dinners with ingredients by weight and estimated nutrition, published with GitHub Pages so recipe importers (schema.org Recipe JSON-LD) can read them.

Add a recipe: put a `data/<slug>.json` file in (copy an existing one), add any new foods to `foods.json` (per 100 g, from USDA FoodData Central or the package label), then run `python3 build.py` and commit everything.

## Meal-prep plans (batches)

A batch is a turnkey meal-prep plan: a few dinners prepped in one session, packed as numbered kits, and finished in a skillet in two or three steps. Each one gets its own page at `batches/<slug>/` with the menu, equipment and packaging, a consolidated shopping list, prep steps by station with tick boxes (saved in the browser), and a printable kit card per dinner with its Nutrition Facts.

Add a batch:

1. Write the recipes as usual in `data/<slug>.json`, each with `"batch": "<batch-slug>"`.
2. Copy `data/batches/creamy-italian-trattoria.json` to `data/batches/<batch-slug>.json` and fill in:
   - `name`, `tagline`, `description`, `servings`, `highlights`
   - `recipes`: recipe slugs in cooking order (they become Dinner 1, 2, ...)
   - `equipment`, `packaging`
   - `shopping`: sections of `[item, amount, what it's for, food id]`; the food id links the item to its Open Food Facts page when there is one (leave it `""` otherwise). Mark an optional section with `"optional": true`.
   - `stages`: prep stations, each with `name`, `note`, `steps` as `[title, detail]`; `"raw": true` flags a raw-meat station, `"optional": true` an optional one. Do raw meat in one station, after the cooked food.
   - `kits`: per recipe slug, `meat` (`fridge` for Dinner 1, `freezer` for the rest), `parts` as `[what, container]` with the raw meat first (bag 1, stored outside the kit), and the label `steps` that refer to the parts by number.
   - `storage`: food-safety notes.
3. Run `python3 build.py`. It stops with a message if a recipe and its batch don't agree.

Keep the plan pages general: no names, dates, weekdays, store names or delivery details. Those belong in private notes, not here.

`menu-dates.json` (not shown on the site) maps dates (America/New_York) to recipe slugs; the build writes `menu.json` for the kitchen display.

## Nutrition labels

Nutrition uses the label of the exact product bought wherever it has been checked, and USDA estimates everywhere else.

- `verified-foods.json` holds one entry per product: brand, product, store, UPC, label serving in grams, per-100 g values, source page, source type (`openfoodfacts`, `retailer`, `brand` or `label photo`), `verified`, and the date checked. The build uses these first, then `foods.json` (USDA).
- Look up a product only when it is new. Never re-check a verified one unless the product or brand changes.
- New lookups go in `labels-raw/*.json` as printed per serving; `python3 tools/merge_labels.py` converts them to per 100 g (blank fields take USDA; a printed 0 takes USDA capped at the label's rounding threshold; `cooked_basis_yield` converts a cooked-weight label to raw).
- Order of sources: Open Food Facts by barcode (`tools/off_lookup.py`, API v2), then the store's or brand's page.
- Anything not verified keeps `scan: true` and goes on a private "Scan these" list for prep day: four photos each (package front, ingredients list, Nutrition Facts panel, barcode). A photo makes it `verified`, source `label photo`, marked to submit to Open Food Facts. Nothing is submitted without the owner's yes (`submit_off` stays false until then).
- Ingredient lines link to the product's Open Food Facts page when `off-products.json` says that barcode has a matching product (`found: true`). `python3 tools/off_lookup.py --check` (read only, needs a network that can reach Open Food Facts) refreshes that file for every barcode in `verified-foods.json`, so a newly added barcode gets its link on the next check and build.

## Writing to Open Food Facts

`python3 tools/off_write.py BARCODE field=value ...` writes product fields and reads them back. It goes to the test server (`world.openfoodfacts.net`); the live site is refused unless `--live` is passed, and a live write still needs the owner's yes.

The login is read from 1Password by `tools/off_auth.py` (Windows `op.exe`, one approval per run) and is never printed or saved. Keep one Login item per server under the same title, one with a URL on `openfoodfacts.net` and one on `openfoodfacts.org`; the script picks the item whose URL matches the target.

Which account, vault and item to use is a local setting and is not in this repo. Put it in `tools/off_auth.local.json` (gitignored):

```json
{"account": "your-account.1password.com", "vault": "Your vault", "item": "Your login item title"}
```

or set `OFF_OP_ACCOUNT`, `OFF_OP_VAULT` and `OFF_OP_ITEM`, which take priority over the file.

## For AI agents

`agents/` is the start page for an agent helping a household use these plans: the solo, shared and joining set-ups, the private plan-sheet layout, how a week runs and the rules for two people editing one sheet. Its text is `agents-src/page.html` and the sheet layout is `agents-src/plan-sheet-template.json`; the build fills in the tables and the list of plans and also publishes the layout as `agents/plan-sheet-template.json`. The Supabase option's schema is `agents-src/supabase-schema.sql`, published as `agents/supabase-schema.sql`. Keep it generic like the rest of the site.

The agents spec is versioned (semantic versioning). Bump `agents-src/version.json` and add the matching entry at the top of `agents-src/changelog.json` with every change to the page, layout or schema: major when a household must change its plan, minor for additions it can ignore, patch for wording. The build stops if the two disagree. It writes `agents/` and `agents/v<major>/`; when a major version goes up, the old `agents/v<old major>/` stays as committed. Each commit that changes `version.json` is a release.

