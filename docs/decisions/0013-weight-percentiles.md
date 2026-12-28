# The percentile of a weigh-in

Issue #132. Builds on [`0012-weigh-ins.md`](0012-weigh-ins.md).

## Decided by Josh (2026-12-27)

- "if we can get public data on percentiles, i would love to present that to the user as far as how they stack up."

The choices this left open were put to him the same day:

- The data: **"Ship on WHO's GPL-3 tables".** On the server only, with the licence beside them. He accepts the reading, which no lawyer has checked, that GPL-3 covers the data files.
- The baby's sex: **"Optional, stored".**
- Clothed weigh-ins: **"All weigh-ins, labelled".** Every weigh-in gets a percentile, by the weight as recorded, and the words say clothed or unclothed.
- A baby born early: **"Add a due date first".** The percentile goes by the corrected age.
- What such a weigh-in shows: **"Corrected only, saying so".** One number, such as "45th percentile for weight at corrected age (WHO)".
- Before the due date: **"No percentile".**
- How long the corrected age is used: first **"Have the agent verify first"**, then, shown that the guidance below disagrees, **"24 months corrected age".** This is the rule of Alberta Health Services, written for the WHO charts.
- After that: **"Percentile by age since birth",** with the words "at this age".
- Which babies: **"Only before 37 weeks".** A baby born 1 to 21 days before its due date is not corrected, and has a percentile from birth.

## Where the data comes from, and what may be done with it

All read on 2026-12-27.

- **The table is the World Health Organization's Child Growth Standards, weight-for-age by day, from its own package `anthro`:** `data-raw/growthstandards/weianthro.txt` in https://github.com/WorldHealthOrganization/anthro at commit b776d8a. GitHub marks the organisation as verified for who.int, and `DESCRIPTION` names the World Health Organization as the copyright holder.
- **It is licensed under GPL-3** (`DESCRIPTION`: "License: GPL-3"; the text is its `LICENSE.md`). That lets anybody copy, change and pass it on, for money or not, if the notices, the licence and the source go with it and a change is marked and dated. Section 13 lets it be combined with work under AGPL-3.0, which this repository is. The repository's licence is for the whole of it; there is no separate word on the data files.
- **Do not take the table from who.int instead.** Its terms for data allow use only "for public health purposes", "minimally" altered, and let it be withdrawn (https://www.who.int/about/policies/publishing/data-policy/terms-and-conditions). Everybody may do anything with what is in this repository, so it cannot keep to that.
- **The CDC's copy was not used** (https://www.cdc.gov/growthcharts/who-data-files.htm). It names no licence, and the CDC says that "most", not all, of its site is in the public domain (https://www.cdc.gov/other/agencymaterials.html).
- **The table equals the one on who.int:** L, M and S are the same for all 1,827 days of both sexes, and the weights worked out from them match every percentile published there to the gram.

## How long the corrected age is used: the guidance disagrees

All read on 2026-12-27.

| Who                                                                                           | What it says                                                                                                                                                                                                           | Where                                                                                                                                                    |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Royal College of Paediatrics and Child Health (United Kingdom), fact sheet on preterm infants | "Gestational correction should be continued until: 1 year for infants born 32-36 weeks, 2 years for infants born before 32 weeks". "You should never gestationally correct for babies born after 36 weeks and 6 days." | https://www.rcpch.ac.uk/sites/default/files/Plotting_preterm_infants.pdf                                                                                 |
| The same, on its chart for 0 to 4 years                                                       | "Gestational correction should continue until at least 1 year of age."                                                                                                                                                 | https://www.rcpch.ac.uk/sites/default/files/2025-11/Boys_0-4_years_growth_chart.pdf                                                                      |
| American Academy of Pediatrics, growth tools, updated 02/13/2026                              | "Use the corrected age of infants and children born preterm until they are 3 years old."                                                                                                                               | https://www.aap.org/en/patient-care/newborn-infant-and-early-childhood-nutrition/newborn-and-infant-nutrition-assessment-tools/term-infant-growth-tools/ |
| Alberta Health Services (Canada), growth chart protocol                                       | By corrected age "up to 24 months corrected age", then "age no longer needs to be corrected"; "in some clinical situations" up to 36 months. Preterm is "less than 37 weeks, 0 days".                                  | https://www.albertahealthservices.ca/assets/info/nutrition/if-nfs-cgm-gc-protocol.pdf                                                                    |
| CDC                                                                                           | Nothing on corrected age in its report on the growth charts or its page on using the WHO ones.                                                                                                                         | https://www.cdc.gov/mmwr/preview/mmwrhtml/rr5909a1.htm, https://www.cdc.gov/growth-chart-training/hcp/using-growth-charts/who-using.html                 |
| World Health Organization, training course on child growth assessment                         | A pre-term birth is "before 37 weeks", and the gestational age is to be recorded. None of its 13 files says to correct the age.                                                                                        | https://iris.who.int/handle/10665/43601                                                                                                                  |

- **They agree on which babies:** those born before 37 weeks.
- **They agree on the first year and on nothing after it.** Josh chose 24 months of corrected age.

## How that is built

These are design choices made while building it, not Josh's.

- **The tables stay in `server/`, and the server works the percentile out.** Do not import them into `client/` or `shared/`: they would then be inside the iPhone app. In 2010 the Free Software Foundation said that the App Store's terms add restrictions that version 2 of the GPL forbids (https://mailman.videolan.org/pipermail/vlc-devel/2010-November/077027.html), and version 3 forbids them too, in section 10. Whether Apple's terms today still do was not established, and this way it does not matter. The website's source is public, as the GPL asks.
- **`weight_percentile` is worked out for each reply and never stored,** so it follows a change of the baby's dates or sex. Such a change gives the weigh-ins no new change number: a device that keeps weigh-ins must read them again when their baby changes.
- **The age is counted in days, by the day it was on the device that logged the weigh-in,** from the offset stored with it. The day of birth is day 0. The server still decides no day of its own.
- **There is no percentile without a date of birth and a sex, before birth, or after 1,826 days** (five years), where the table ends.
- **Born before 37 weeks means more than 21 days before the due date,** which is at 40 weeks. A baby born nearer to it, on it or after it goes by the age since birth and keeps the words "at this age", as the guidance says. Its weigh-ins before the due date have a percentile.
- **`is_age_corrected` comes with the percentile,** so the words are never worked out from the dates a second time.
- **24 months is 731 days after the due date.** The last corrected day is day 730, and day 731 goes by the age since birth. WHO's package counts a month as 30.4375 days and says "below 24 months (i.e. below 731 days)" (`R/anthro-package.R` and `R/z-score.R` in the commit above, read on 2026-12-27). The number steps on that day, because the age compared jumps by the days the baby was early.
- **A due date is not checked against the date of birth.** One far too late gives no percentile until it has come.
- **The words say only what the number is,** with "Below the 1st" and "Above the 99th" at the ends. There is no advice, colour or alarm.
- **A baby's `sex` is female, male or null,** and the form starts at "Not said". It and `due_date` are erased with the rest when the baby is deleted, the form says what they are for, and the privacy policy names them.
