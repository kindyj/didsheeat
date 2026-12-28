# The percentile of a weigh-in

Issue #132. Builds on [`0012-weigh-ins.md`](0012-weigh-ins.md).

## Decided by Josh (2026-12-27)

- "if we can get public data on percentiles, i would love to present that to the user as far as how they stack up."

## Where the data comes from, and what may be done with it

All read on 2026-12-27.

- **The table is the World Health Organization's Child Growth Standards, weight-for-age by day, from its own package `anthro`:** `data-raw/growthstandards/weianthro.txt` in https://github.com/WorldHealthOrganization/anthro at commit b776d8a. GitHub marks the organisation as verified for who.int, and `DESCRIPTION` names the World Health Organization as the copyright holder.
- **It is licensed under GPL-3** (`DESCRIPTION`: "License: GPL-3"; the text is its `LICENSE.md`). That lets anybody copy, change and pass it on, for money or not, if the notices, the licence and the source go with it and a change is marked and dated. Section 13 lets it be combined with work under AGPL-3.0, which this repository is. The repository's licence is for the whole of it; there is no separate word on the data files.
- **Do not take the table from who.int instead.** Its terms for data allow use only "for public health purposes", "minimally" altered, and let it be withdrawn (https://www.who.int/about/policies/publishing/data-policy/terms-and-conditions). Everybody may do anything with what is in this repository, so it cannot keep to that.
- **The CDC's copy was not used** (https://www.cdc.gov/growthcharts/who-data-files.htm). It names no licence, and the CDC says that "most", not all, of its site is in the public domain (https://www.cdc.gov/other/agencymaterials.html).
- **The table equals the one on who.int:** L, M and S are the same for all 1,827 days of both sexes, and the weights worked out from them match every percentile published there to the gram.

## How that is built

These are design choices made while building it, not Josh's.

- **The tables stay in `server/`, and the server works the percentile out.** Do not import them into `client/` or `shared/`: they would then be inside the iPhone app. In 2010 the Free Software Foundation said that the App Store's terms add restrictions that version 2 of the GPL forbids (https://mailman.videolan.org/pipermail/vlc-devel/2010-November/077027.html), and version 3 forbids them too, in section 10. Whether Apple's terms today still do was not established, and this way it does not matter. The website's source is public, as the GPL asks.
- **`weight_percentile` is worked out for each reply and never stored,** so it follows a change of the baby's date of birth or sex. Such a change gives the weigh-ins no new change number: a device that keeps weigh-ins must read them again when their baby changes.
- **The age is counted in days, by the day it was on the device that logged the weigh-in,** from the offset stored with it. The day of birth is day 0. The server still decides no day of its own.
- **There is no percentile without a date of birth and a sex, before birth, or after 1,826 days** (five years), where the table ends.
- **It is not adjusted for a baby born early,** and the app does not ask. The number is for the age since birth.
- **It is not adjusted for clothes.** The weight is taken as it was recorded, and the words beside it say when the baby was clothed.
- **The words say only what the number is:** "45th percentile for weight at this age (WHO)", or "Below the 1st" and "Above the 99th". There is no advice, colour or alarm.
- **A baby's `sex` is optional: female, male or null.** The form starts at "Not said" and says what it is for. It is erased with the rest when the baby is deleted, and the privacy policy names it.
