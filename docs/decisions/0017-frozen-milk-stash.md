# The frozen milk stash

Issue #25. Builds on [`0002-entries.md`](0002-entries.md) and [`0014-home-at-a-glance.md`](0014-home-at-a-glance.md).

## Decided by Josh (2026-12-22)

- How the stash is tracked: "Mark pumpings frozen, bottles from freezer, with an option for fortified breast milk which is typically 3 ounces of breast milk mixed with two scoops of formula."
- Daily use: **"Average freezer use, last 7 days".** Days left is the frozen total divided by the average amount that came out of the freezer a day over the last 7 days; with too little history it says so.
- Fortified bottles: **"Household recipe, stash loses only the milk".** "The household sets its recipe once (default: 3 oz of breast milk with 2 scoops of formula; stored as `milk_volume_ml` per `formula_scoops`)." "The scoops are recorded and are not counted as volume."

## How the rest is built

These are choices made while building it, not Josh's.

- **The stash is worked out each time it is read, and never stored:** every pumping's `frozen_volume_ml` less the `volume_ml` of every bottle from the freezer, for all the household's babies. So an edited or deleted entry is followed.
- **The whole amount of a fortified bottle is breast milk.** Josh's decision of 2026-12-22 has this sentence: "Logging a fortified bottle records the amount fed; if it is marked from the freezer, the stash goes down by the breast-milk part only, worked out from the recipe." The reading that was built: the recipe says how much milk goes with how many scoops, and scoops have no volume, so a bottle of 90 ml takes 90 ml from the stash. The recipe gives its scoops.
- **A fortified bottle keeps the recipe it was logged by,** in `recipe_milk_volume_ml` and `recipe_formula_scoops`, so a later change of the recipe does not change it. The server puts it there; a device does not send it. A bottle saved before this has none, and its scoops are not shown.
- **The last 7 days are seven times 24 hours back from now,** by the server's clock. No day of a caregiver's is worked out.
- **Too little history is less than 7 days since the first bottle from the freezer.** Dividing the use of two days by seven would say that the milk lasts longer than it does.
- **With nothing used in the last 7 days there is no number of days,** and the screen says why.
- **The days are rounded down.**
- **More out than in is shown as an amount not known.** It happens when milk frozen before the household logged any is used. There is no way yet to enter that milk.
- **Deleting a baby erases its bottles,** as [`0009-deleting-a-baby.md`](0009-deleting-a-baby.md) says, so the milk they took is counted in the stash again.
- **Any caregiver sets the recipe,** as any caregiver sets a feeding schedule. It is a row of its own with no marker, and the newest change is kept.
- **It has a screen of its own, Frozen milk, opened from home's More,** which holds the links. Home and the settings menu stay as they were drawn. The recipe is on that screen.
