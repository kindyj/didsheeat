# Home on one screen

Issue #136. Builds on [`0003-client-screens.md`](0003-client-screens.md) and [`0011-next-bottle.md`](0011-next-bottle.md).

## Decided by Josh (2026-12-27)

- Of the designs drawn for him he chose "A2": "ship it".
- "right now it says next bottle at 40 ml, but thats if we fed her right now, not if we fed her at the intended next feeding, at three hours, those two things need to be distuighished".
- "another concern for babies is the last time they pooped. its easy to forget and important to know if its been a while".
- "we also want to flag if its been more than 6 hours without a wet diaper. thats a dehydration flag".

## Drawn in A2, and not ruled on one by one

- **The next feeding is the large amount until it is due, and "If fed now" from then on.** Neither moves.
- **The wet flag says what was recorded, "No wet diaper for 7 h", and gives no advice.** Its colour is never alone: it has a "!" and words of its own.
- **At exactly 6 hours there is no flag.** It shows from the first moment after.
- **A long time since a dirty diaper is shown and never flagged.** From a day on, the weekday stands where the time of day was.
- **A running timer's time leads to "When did it end?",** where an earlier end is given.

## How the states that were not drawn are built

These are choices made while building it, not Josh's.

- **The next feeding has the feeding amount of the day it is due on,** by the caregiver's clock. One due after midnight on a day the amount goes up shows the higher amount the evening before. "If fed now" goes by today.
- **No feeding schedule, or one that cannot be read: neither amount is shown,** and the rest stays. The two cannot be told apart, so home does not ask for a schedule to be set.
- **A schedule and no feeding in the last 7 days: "If fed now" is the large one,** and is the feeding amount. The next feeding says "no time yet", as there is nothing to count from.
- **No wet or no dirty diaper in the last 7 days: its place says "None in the last 7 days".**
- **With no wet diaper among them, the flag goes by how long diapers have been logged.** Dirty ones alone for more than 6 hours are flagged, as "No wet diaper in the last 7 days". A household that has just begun, or that logs no diapers, is not.
- **"Add the amounts" is a button below the pumping it belongs to,** for as long as that has none.
- **While home is being read, or cannot be, the bar is there.** Bottle, the diapers and More work. Left and Right wait, because a timer may be running that has not been read.
- **What did not get through is said on the bar, above the button that sends it again.** Bottle and More stay. More closes as a pumping timer is started, so a start that failed is sent again from the bar too.
- **A breast timer takes the place of Left and Right,** with Bottle still at the end of the row. Several timers are shown one above another.
- **On a screen too low for it all, what is read scrolls and the bar stays.** The bar takes four fifths of the height at most and then scrolls by itself.
- **An amount is always shown whole.** It has no limit of lines. The two are measured out of sight at the phone's own text size, both are set smaller by up to a third where half the row is too narrow, and past that they go one above the other. React Native's `adjustsFontSizeToFit` was not used because it does nothing on the web.
- **On a screen lower than 700 points the wet flag comes above the amounts,** which is an exception to its place not moving. In its own place it was partly or wholly behind the bar with timers running. The height counted is less where the phone's text is set larger. It goes back below them on a taller screen, and a calm "Last wet" never moves.
- **A next feeding that was due on another day says which,** "was due Thu at 10:10 pm".
- **More is React Native's own `Modal`,** which keeps the keyboard and a screen reader inside it and closes on Escape.
