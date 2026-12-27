# A baby's feeding schedule

Issue #26.

## Decided by Josh (2026-12-22)

- Where the amount is used: **"Shown and pre-filled".** "The baby's current feeding amount shows on the home screen and the bottle form starts with it filled in; the caregiver can change the number before saving."
- End of the schedule: **"Optional upper limit".** "A caregiver may set a maximum amount; the schedule stops raising once the amount reaches it. With no maximum it runs until a caregiver pauses or edits it."
- "So a schedule is, per baby: current amount (`volume_ml`), step (`volume_ml`), the weekdays it steps up (by the caregiver's local day), an optional maximum, and paused or not."

## How that is built

- **What is stored is the amount and the instant and offset it was set at.** What it has risen to is worked out by `feedingAmountOn` in `shared/`, which is given the caregiver's day. The server never works it out, because it never decides what day it is for a caregiver, and nothing has to run at midnight.
- **An amount set on a day it goes up is that day's amount.** The first step is on the next chosen weekday after it.
- **Every save sets the amount again,** as it was shown or typed in the form, with the instant it was. So a change of the days or the step never alters what the amount has already come to, and a schedule that was paused goes on from where it stopped.
- **The last step goes to the maximum and not past it.** With no maximum the amount stops at 2,000 ml, the most a bottle can be logged with.
- **A schedule is not an entry.** Like a running timer it is a row of its own with no change number and no marker. Its key is the baby's id, so sending it twice leaves one, and the newest change is kept.
- **Any caregiver sets it,** as any caregiver may change a baby's name.
- **Deleting a baby removes its schedule in the same write.** The baby's marker keeps a late change to the schedule out.
- **The bottle form does not wait for the amount.** It fills in when it has been read, unless something was typed first, and then stays as it is while the form is open.
