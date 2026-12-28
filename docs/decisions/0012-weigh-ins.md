# Two ways to weigh a baby, and clothed or unclothed

Issue #129.

## Decided by Josh (2026-12-27)

- "build in the weigh-ins. we need both a direct weigh in and a subtractive one for when someone is holding the baby on the scale. we also want to mark it as clothed or unclothed."

## How that is built

These are design choices made while building it, not Josh's.

- **Only the baby's weight is stored, not the two readings of a subtractive weigh-in, nor that it was one.** A reading is the weight of an adult, which is that person's own health data: everybody in the household would see it, and nothing needs it once the difference is known. So a weigh-in to change opens as a direct one, with its weight filled in.
- **The difference is worked out in the caregiver's units and rounded to a gram once.** Two readings rounded first can leave it a gram out.
- **A reading in US units is pounds with a decimal,** as a bathroom scale shows it, not pounds and ounces.
- **The limits of a baby's weight, 200 g to 50 kg, hold for the difference.** A reading has none of its own. The form shows the difference as soon as it is one that can be saved.
- **A new weigh-in cannot be saved until clothed or unclothed is chosen,** and neither is chosen for the caregiver: a choice made in advance would be recorded without anybody having looked.
- **`is_clothed` is null for a weigh-in saved before this.** Nothing is shown for it, and it can be changed and saved without choosing. The server takes null for that reason.
- **The column is added with a `CHECK` of its own that refuses it on a marker,** so the table did not have to be rebuilt.
