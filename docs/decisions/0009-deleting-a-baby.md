# Deleting a baby

Issue #41.

## Decided by Josh (2026-12-22)

- **"Erase the baby and all its entries".** Deleting a baby follows the rule for deleting one entry: "on the server the baby's name and date of birth and the contents of every entry recorded for it are erased in the same write, and markers are kept so every caregiver's device removes them on its next catch-up read."
- **"Running breast timers for that baby are removed."**
- **"Only the household's owner may do it (the owner role is #35; build this after it), and the screen asks the owner to type the baby's name to confirm."**
- **"No undo."**

## How that is built

- **A baby's marker keeps what an entry's marker keeps:** its id, household, `updated_at_ms`, `is_deleted` and `change_number`. When the baby was added is erased with the rest, and a `CHECK` refuses a marker that holds anything more.
- **Changes to babies are numbered like changes to entries,** and `GET /api/babies/changes` gives them. `GET /api/babies` lists only the babies that are not deleted.
- **A deletion older than the last change to the baby itself loses,** as for an entry. Once it stands, every entry of the baby is erased, whenever it was changed, and a marker's `updated_at_ms` never goes back.
- **Each erased entry gets a change number of its own above the highest of its kind,** in the order they had. No row is removed, so the highest never falls: the next number is one more than it, and a number used twice would hide a change from a device.
- **A write to an entry that is already deleted answers with its marker, even when its baby is deleted too.** A new entry or timer for a deleted baby gets 404.
- **A timer that is removed writes no feeding,** and stopping it afterwards gets 404.
- **Who the owner is, is read inside the transaction that makes the change.** Another caregiver gets 403 for any id, and an owner gets 404 for a baby that is not in their household.
- **Pumpings and pumping timers stay,** because they are about no baby.
- **A device that sees a baby gone drops everything it had read and reads again.** It stays on the baby it had switched to unless that is the one deleted.
