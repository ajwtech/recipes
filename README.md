# Recipes

Meal-prep dinners with ingredients by weight and estimated nutrition, published with GitHub Pages so recipe importers (schema.org Recipe JSON-LD) can read them.

Add a recipe: put a `data/<slug>.json` file in (copy an existing one), add any new foods to `foods.json` (per 100 g, from USDA FoodData Central or the package label), then run `python3 build.py` and commit everything.

`menu-dates.json` maps dates (America/New_York) to recipe slugs; the build writes `menu.json` for the kitchen display.
