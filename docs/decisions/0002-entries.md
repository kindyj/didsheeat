# How entries are stored, edited and deleted

Feedings, diapers, pumpings and weigh-ins all follow these rules.

## Decided by Josh (2026-12-22)

- **An entry outlives the account that logged it.** When a caregiver deletes their account and others remain, their entries stay with the household and the author is blanked.
- **Deleting an entry erases its contents at once and keeps only a marker.** There is no undo.
- **A bottle holds breast milk, formula or fortified breast milk,** and one with breast milk in it can be marked from the freezer.

## How that is built

- **Every write is a `PUT` or `DELETE` to an id made on the device,** and carries `updated_at_ms` from the device. The newest change is kept, and an equal one changes nothing. The answer is always what the server now holds, so a device whose change lost learns the winner from the reply.
- **Deletion is final.** It wins over an edit made in the same millisecond, and no later edit brings the entry back. A deletion older than the last edit loses, like any older change.
- **An instant before 2000 or more than a day ahead is refused.** A change dated far ahead would block every later change until that date.
- **A duration is at most 24 hours and a volume at most 2,000 ml.** A breast timer left running for longer stays until it is stopped with an earlier end. Names and notes are one line, with no control characters.
- **A write names every field, with null for none.** A field left out would otherwise erase what was there without anyone noticing.
- **A field of the other feeding method is dropped, not refused.** A breast feeding sent with a `volume_ml` is saved without it.
- **A caregiver who leaves the household without deleting their account stays the author, by id.** The household's list of caregivers no longer has that id.
- **Ids are unique within a household,** so the primary key is `(household_id, id)`, and an entry's reference to its baby includes the household.
- **Catching up goes by `change_number`, not by time.** The server numbers each change in a household as it arrives. An entry made offline arrives with an old `updated_at_ms`, which a cursor made of times would skip.
- **A running breast timer is not an entry.** It is a row of its own, with no marker. Stopping it writes the feeding under the timer's id and deletes the timer in one transaction, so stopping twice leaves one feeding and a late start is refused.
- **Each kind of entry numbers its own changes** and has its own `changes` route. A device keeps one `since` for each kind, and a number of one kind is never compared with a number of another.
- **A pumping timer works as a breast timer does,** with no side to switch and no baby.
- **A pumping's volumes may be null, meaning not measured,** because stopping a timer writes the pumping before anyone has read the bottles. Zero means that side gave nothing.
- **A pumping records how much of it was frozen,** in `frozen_volume_ml`: null for none, and never more than the two sides together.
- **Several timers may run for one baby at once.** Two caregivers who both press start get two timers and then two feedings, and nothing is lost.
- **The kinds of a feeding are listed in `shared/`, not in a `CHECK`,** which SQLite cannot change without rebuilding the table.
