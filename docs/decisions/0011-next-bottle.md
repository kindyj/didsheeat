# The next bottle, and millilitres first

Issue #126. Builds on [`0010-feeding-schedule.md`](0010-feeding-schedule.md).

## Decided by Josh (2026-12-27)

- "i want to display the size of the next recommended bottle based on how much time has passed. so if our goal is 480 ml a day, after 3 hours we would feed the baby 60 ml if were doing 8 feedings a day." A schedule also holds "how many feedings per day". "we up the bottle 4 ml on mondays and thursdays. thats 32 ml up for the day."
- Millilitres: **"ml by default".** The setting stays, and millilitres and kilograms are what holds until a caregiver chooses.
- A long gap: **"No cap".** The next bottle is exactly the formula.
- The feedings counted over the last three days: **"Shown only".** The daily amount stays the feeding amount times the number the caregiver chose.

## How that is built

- **The daily amount is the day's feeding amount times `feedings_per_day`,** and the next bottle is its share for the time since the last feeding, to the nearest millilitre: `dailyVolumeMlOn` and `nextBottleVolumeMl` in `shared/`. Like the feeding amount, neither is stored and the server works neither out.
- **The time counts from when the last feeding of either method was,** among those of the last 7 days, which is as far back as home looks. With none, the next bottle is the feeding amount.
- **Its only limit is 2,000 ml,** the most a bottle can be logged with.
- **The bottle form starts with the next bottle** where it started with the feeding amount. Just after a feeding, when it comes to nothing, the form starts empty.
- **A schedule saved before this has 8 feedings a day,** and a baby's first schedule starts with 8 in the form. A schedule has from 1 to 24.
- **Home counts the feedings a day over the three days before today,** to a tenth, once each of the three has a feeding. It is shown and changes nothing else.
- **The units a caregiver has not chosen are metric.** The choice is kept on the device, so a device where nobody chose changes to millilitres and kilograms, and one where ounces were chosen keeps them. A new household is made with metric too.
