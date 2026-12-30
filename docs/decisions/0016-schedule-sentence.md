# The feeding schedule as a sentence

Issue #145. Builds on [`0010-feeding-schedule.md`](0010-feeding-schedule.md), [`0011-next-bottle.md`](0011-next-bottle.md) and [`0014-home-at-a-glance.md`](0014-home-at-a-glance.md). What is stored and how it is worked out are as they were.

## Decided by Josh (2026-12-28)

- Of the schedule designs drawn for him he chose "B", a sentence whose numbers are pressed to change: "i like B."
- Why: "The wording is very confusing. Such as feeding amount today, sounds like it should be the total for the day and not the per bottle amount."

## Drawn in B, and not ruled on one by one

- **An amount says "in each bottle", "each bottle" or "one bottle", and a total says "a day".**
- **"Going up" takes the place of "Running",** because pausing stops only the rises.
- **The glossary's "feeding amount" stays,** and so does home's More. This screen no longer says it.
- **What nobody has chosen is a dashed blank that asks its question.** 8 feedings is filled in, and no maximum reads "until you stop it".
- **Done puts a change in the sentence. Nothing is sent until Save schedule,** which stays at the foot of the screen.
- **With one baby the title says whose schedule it is.** With several the row of names does.

## How the rest is built

These are choices made while building it, not Josh's.

- **Done, Escape and a press beside the sheet do the same:** they take what was typed. An iPhone's number keys have no key that closes them, so a press beside the sheet is how a caregiver puts them away, and it must not lose the number.
- **What cannot be read is refused in the sheet,** in the words of the design's table, with a button "Leave it as it was" below them. A sheet where nothing was changed always closes, an empty one too.
- **A maximum below the amount in each bottle is said above Save as soon as it is so,** not in a sheet. Either number may be the wrong one, and refusing one would stop a caregiver who means to change both.
- **Save names the first thing missing, in the order of the sentence:** the amount, the days, then "Choose how much each bottle goes up by."
- **A first schedule is set by pressing each blank.** One sheet does not open the next.
- **The other sheets use the small words drawn for option A,** which rule out the wrong reading: "How many you plan for, breast and bottle together.", "Each time it goes up. Not the total for the day." The sheet of the step also says what it makes: "The first time, each bottle goes from 90 ml to 94 ml."
- **Every day reads "Every day each bottle goes up by".** A next rise a week away is "from next Fri", as "from Fri" on a Friday would be today. On a screen left open until the day itself it is "from today".
- **Paused reads "paused at 90 ml",** and in place of the next rise "While paused, each bottle stays the same." At its maximum it reads "at its maximum" and "Each bottle stays the same from here." With no maximum, at the 2,000 ml a bottle can be logged with, it reads "as high as it goes".
- **The time between feedings is to five minutes,** after the word "about".
- **In ounces a day's total is to the half ounce and says "about".** A bottle is stored to the millilitre, so eight of 3 oz come to 24.08 oz. One feeding, or a total below an ounce, is given as it is. Home's More still shows hundredths.
- **After a save the button reads "Saved" for 0.7 seconds, and then home opens.** Save is where home has the buttons that log a diaper with one press, so a second quick press would have logged one.
- **A sheet, and the page it uncovers, take no press for half a second.** Otherwise the second of two quick presses lands on what has come under the finger: a day or "No, paused" in the sheet on a small phone, or Save below the button that closed it. This holds for every sheet as it opens, home's More too.
- **Nothing can be changed from the press on Save until it fails or home opens,** as a change made then would not be in what was sent.
- **An amount typed again after midnight is that day's amount,** the same number too. A sheet nobody typed in changes nothing.
- **A save that fails or is refused is said above Save, and every change stays.** A schedule does not go through the outbox, as before. The outbox is planned (#43) and not built. Leaving the screen or choosing another baby without saving drops the changes, as before.
- **Each part is heard with the words around it,** such as "with 90 ml in each bottle", and the loose words are not read out. One after another the buttons say the sentence. The words are laid out one by one, because a button inside a `Text` does not stand on the line on an iPhone.
- **A sheet moves up whole when the keyboard opens.** It stands at the bottom, where the keyboard would cover it. This holds for every sheet.
