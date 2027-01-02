# Glossary

One word for each concept, the same in the schema, the API, the code and the screens. Add a word here before using it anywhere else.

| Word                 | Means                                                                                                                                   | Do not say                           |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| **household**        | The people who track the same babies together, and everything they record. Every entry belongs to one.                                  | family, group, account, team         |
| **caregiver**        | A person who signs in: a parent, a partner, a sitter. Belongs to a household.                                                           | user, parent, member                 |
| **owner**            | The one caregiver who invites and removes people and can delete a baby. The role is never shared.                                       | admin, head, primary caregiver       |
| **baby**             | A child being tracked. A household can have several.                                                                                    | child, kid, infant                   |
| **due date**         | The day a baby was expected, given by choice: `due_date`.                                                                               | EDD, expected date, term date        |
| **sex**              | Female or male, given for a baby by choice: `sex`, null when nobody said.                                                               | gender, girl, boy                    |
| **entry**            | One thing a caregiver recorded about a moment: a feeding, a pumping, a diaper or a weigh-in.                                            | event, log, record, item             |
| **feeding**          | A baby being fed, at the breast (a side and a duration) or from a bottle (its contents and `volume_ml`).                                | meal, nursing, feed                  |
| **contents**         | What is in a bottle: breast milk, formula or fortified breast milk (breast milk with formula added).                                    | milk type, bottle kind               |
| **from the freezer** | A bottle whose breast milk had been frozen: `is_from_freezer`.                                                                          | thawed, stash bottle                 |
| **feeding amount**   | How much a baby is given in a bottle at present: what its feeding schedule has come to today.                                           | target, goal, dose                   |
| **feeding schedule** | How a baby's feeding amount goes up: a step, the weekdays, an optional maximum, and paused or not.                                      | plan, ramp, program                  |
| **step**             | How much the feeding amount goes up on each of the chosen weekdays: `step_volume_ml`.                                                   | increment, raise, increase           |
| **feedings per day** | How many feedings a day a caregiver plans for a baby in its feeding schedule: `feedings_per_day`.                                       | frequency, interval, rhythm          |
| **daily amount**     | What a baby is given in a day at present: the feeding amount in each of the feedings per day.                                           | daily goal, quota, intake            |
| **next bottle**      | How much to give if fed now, as home says it: the daily amount's share since the last feeding.                                          | recommendation, suggestion, dose     |
| **next feeding**     | The feeding that comes next by the schedule: when it is due, and the feeding amount of that day.                                        | upcoming feed, target time           |
| **due**              | When the next feeding is to be: the last feeding plus 24 hours divided by the feedings per day.                                         | expected, scheduled, late            |
| **breast timer**     | A breast feeding under way: the side in use and when it started. Stopping it writes the feeding.                                        | nursing session, stopwatch           |
| **pumping**          | A caregiver expressing milk: `volume_ml` for each side and a duration. It belongs to no baby.                                           | expression, pump session             |
| **frozen**           | How much of a pumping was put in the freezer: `frozen_volume_ml`.                                                                       | stashed, stored, saved               |
| **stash**            | The household's frozen breast milk now: what was frozen less what bottles took from the freezer. The screens say "Frozen milk".         | freezer supply, inventory            |
| **days left**        | How long the stash lasts at the average use of the last 7 days. The screens say "Lasts about".                                          | runway, forecast                     |
| **recipe**           | How much breast milk the household fortifies with how many scoops: `milk_volume_ml`, `formula_scoops`.                                  | ratio, mix                           |
| **scoop**            | A measure of formula powder. It is counted and has no volume.                                                                           | spoon, serving                       |
| **pumping timer**    | A pumping under way: when it started. Stopping it writes the pumping.                                                                   | pump session, stopwatch              |
| **diaper**           | A diaper change: wet, dirty or both.                                                                                                    | nappy, change, potty                 |
| **wet flag**         | What home shows in place of the last wet diaper once that was more than 6 hours ago.                                                    | alert, warning, alarm                |
| **weigh-in**         | A baby's weight at a moment, in `weight_grams`.                                                                                         | weight, measurement, growth          |
| **weigh-in units**   | The units weigh-ins are shown and typed in on a device: `weigh_in_units`. Those of bottles until chosen.                                | scale units                          |
| **direct**           | A weigh-in with the baby alone on the scale.                                                                                            | plain, normal                        |
| **subtractive**      | A weigh-in with somebody holding the baby: what the scale shows less what it shows for that person alone.                               | held, difference, tare               |
| **reading**          | What a scale shows in a subtractive weigh-in. Only the difference of the two is stored.                                                 | gross weight                         |
| **clothed**          | What the baby was at a weigh-in, or else unclothed: `is_clothed`, null when nobody said.                                                | dressed, naked                       |
| **percentile**       | The share of babies of the same sex and age that weigh less than at a weigh-in: `weight_percentile`.                                    | rank, score, centile                 |
| **corrected age**    | The age of a baby born early, counted from the due date: `is_age_corrected`.                                                            | adjusted age, gestational correction |
| **timeline**         | Everything recorded on one day, every kind in one list by time.                                                                         | feed, history, activity              |
| **bar**              | What stays at the bottom of home: the running timers and the buttons that log something.                                                | toolbar, footer, dock                |
| **More**             | What the bar opens for the rest of home: the pumping form and timer, the schedule and the links.                                        | menu, drawer, overflow               |
| **settings menu**    | What settings open as: This device, Babies, Household and Account, each a screen of its own.                                            | sections, categories, preferences    |
| **this device**      | What is chosen for one phone or browser and kept on it: the appearance, the units and the baby looked at.                               | local settings, profile              |
| **outbox**           | The entries saved on the device that the server has not confirmed yet. Sending one twice leaves one entry. Planned (#43) and not built. | queue, sync list, pending, drafts    |
| **marker**           | What stays of a deleted entry or baby so that other devices delete it too. It holds none of the contents.                               | tombstone, trash                     |
| **change number**    | The order in which changes in a household reached the server. A device catches up from the last it read.                                | version, revision, timestamp         |
| **account**          | A caregiver's email address, with a password, a Google identity or both. Deleting it deletes them too.                                  | login, profile                       |
| **Google identity**  | The Google account a caregiver signs in with, by the id Google gives it. A caregiver has one at most.                                   | social login, linked account         |
| **trip to Google**   | One sign-in with Google, from the press of the button until the browser is back. Its secrets serve once.                                | OAuth flow, handshake                |
| **sign-up**          | An email address and password waiting for the mailed link. There is no caregiver until it is opened.                                    | registration, pending user           |
| **session**          | One signed-in device. Its bearer token is shown once, at sign-in.                                                                       | login, device                        |
| **invitation**       | A mailed link that moves the caregiver with that address into the household.                                                            | invite, request                      |
| **backup**           | A copy of the whole database on one day (UTC), kept away from the server's disk for 30 days.                                            | dump, snapshot, archive              |
| **build**            | One finished export of the website, known by when it was made. The screens say "version".                                               | release, bundle                      |
| **app shell**        | The website's own page, scripts, fonts and icons, which the browser keeps so that the app opens.                                        | offline copy                         |
| **origin check**     | Whether a request carries the secret that Cloudflare adds to each one. Off until its setting is there.                                  | gateway, firewall, proxy check       |

In code a weigh-in is `weigh_in` in a column or field name and `weigh-ins/` as a folder.
