# Changelog: agents spec

Semantic versioning: major = a household must change something, minor = additions a plan can ignore, patch = wording and fixes.

## 1.4.0 (2026-12-07, minor, schema 1.1.0)

- Kitchen Live can recognise the household's voices on each phone, so Kitchen commands are ticked under the right name. Voiceprints stay on the phone that learned them and are never sent anywhere.
- After Chef answers, people can carry on without the wake word for a few seconds. A new script action, addressed, checks whether each line was meant for Chef, with its own daily limit (AI_DAILY_ADDRESS) and model (AI_ADDRESS_MODEL). Nothing from it is saved.
- The klAddressed hook now returns a promise of assistant, other or unclear instead of true or false.

**To upgrade:** Paste the new kitchen-sheet.gs and deploy a new version; the page works with the old script, but the check then treats every follow-up line as unclear.

## 1.3.0 (2026-12-07, minor, schema 1.1.0)

- Kitchen Live voice: Hey Kitchen runs fixed commands on the phone at no cost, and two phones that hear the same command no longer both act.
- Added Chef, an optional AI helper with a wake word per person (Hey Chef and Hey Sous by default), set up in the same script with AI_PROVIDER, AI_API_KEY and daily limits. Anthropic is the first supported provider.
- The script keeps the household's shared Chef conversation in a Conversation tab it creates itself. It is not part of the plan layout, so the schema version is unchanged.

## 1.2.0 (2026-12-06, minor, schema 1.1.0)

- Added two optional tabs: Orders (one row per store: total, card, why that card, delivery window, Checked out and Checked out by) and Inventory (what is already on hand).
- Shopping is now ordering: the household's assistant fills the carts and picks the card, a person checks out, and Got it means unpacked from the delivery.
- Added Kitchen Live: a screen at /kitchen/ that reads and ticks a household's own sheet through a small Apps Script web app, with the script and setup steps.

**To upgrade:** Nothing has to change. To use Kitchen Live or track orders, add the Orders tab (and Inventory if wanted) with the headers above, then follow the Kitchen Live steps.

## 1.1.0 (2026-12-06, minor, schema 1.0.0)

- Added the Supabase option: a database schema (schema 1.0.0) with households, members, invites, weeks, dinners, prep steps and groceries, row-level security, and ticks that record who and when.
- Added versioning: this changelog, the rules for major, minor and patch, a stable copy of each major version, and a record of the spec version inside each plan (How to use tab cells B1:C2, or the plan_meta table).

**To upgrade:** Nothing has to change. Optionally add the version cells to the How to use tab: B1 'Spec version', C1 '1.1.0', B2 'Local changes', C2 'None'. A plan with no version cells is treated as 1.0.0.

## 1.0.0 (2026-12-06, major)

- First release: the Google Sheet layout (Dinners, Prep day, Groceries, How to use) with checkboxes and Cooked by, Done by and Got by columns; the three set-up paths (on your own, with a partner, joining); how a week runs; the rules for sharing one plan.

