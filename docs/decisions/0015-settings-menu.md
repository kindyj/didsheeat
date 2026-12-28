# Settings as a menu of four

Issue #143. Builds on [`0003-client-screens.md`](0003-client-screens.md), [`0006-household-owner.md`](0006-household-owner.md) and [`0012-weigh-ins.md`](0012-weigh-ins.md).

## Decided by Josh (2026-12-28)

Of the settings designs drawn for him he chose "B" (by who it affects) and said "ship it". His answers to what the designs left open:

- The weigh-in units in both places: "As Drawn". They are on the weigh-in page and in settings, as one shared choice.
- Until the weigh-in units are chosen: "follow until chosen". They follow the other units choice.
- The feeding schedule: "both". It is linked from settings and from home's More.
- An owner with others in the household: "As Drawn". The reason takes the place of Leave this household; no button that is refused.

## Drawn in B, and not ruled on one by one

- **The four are This device, Babies, Household and Account,** and each line says what is set now and whom a change affects.
- **What the owner can do about a person is on that person's own screen.**
- **Removing, leaving and deleting have an outline in the colour of danger and stand below a line,** away from everyday actions. The button that then does it is filled with that colour.

## How the rest is built

These are choices made while building it, not Josh's.

- **A caregiver who is not the owner** sees the list of people with no way into a person, who the owner is in place of the invitation, and Leave this household as a button. The line of the menu says "and you are not the owner". The hint about deleting a baby is the owner's alone. The address of a person's screen, opened anyway, says that only the owner can change that.
- **Alone in a household** there is no Leave this household, as before, and the menu says "Only you".
- **The reason in place of Leave is shown when the household last read has the signed-in caregiver as its owner and somebody else in it.** That is the server's own condition, and the words are the server's. What was read can be up to 30 seconds old, so the server still decides, and a refusal is shown as before.
- **The menu names one baby or two while the names are short,** and otherwise counts them, so that it does not grow.
- **While something is being read its line says "Loading…", and when it cannot be read the line goes without.** The four links work all the same. The problem is said once, with one button that reads everything again. The other screens do likewise. Signing out and deleting the account wait for no read.
- **A feeding schedule that could not be read says nothing,** and "None yet" only when the baby is known to have none.
- **A baby's feeding schedule is opened by a press, not by an address.** The press chooses the baby first; an address opened in another tab would show the baby chosen before. Home then shows that baby too.
- **Under the weigh-in units, the screen says that they follow the choice above** until one is made for them.
- **A button that confirms never appears where the button that opened its question was,** so that a second quick press does not answer it. What stands above the opening button stays while the question is asked, and the question's own words come before its answer. This holds for leaving, removing, handing over, deleting the account and deleting a baby. The drawing takes away what is above. Before changing the words or the layout of one of these, measure the gap between the two buttons at every width from 320 to 460 points: the tests see that the words stay, not where the buttons are.
- **After a removal or a hand-over, no screen shows the household it had read before.** Household says "Loading…" until it has been read again.
- **The menu's line for Account says what is true for whoever reads it.** Only a caregiver who may leave is told "Affects only you: sign out, leave, delete", as drawn. An owner of others reads "Sign out, and how to leave or delete", and somebody alone "Sign out, or delete your account", because that deletes the babies and entries too.
- **Each row on Babies is heard with the baby's name.** The feeding schedule's row is a button to a keyboard and a screen reader, because on the web a link without an address ignores the keys.
- **The legal links are on Account and at the foot of the menu.** The issue names the first and the drawing the second.
- **A baby's own screen and the one for adding a baby lead back to Babies,** and saving or deleting a baby returns there, not to the menu. Adding a baby goes to home, as before.
- **On a screen lower than 700 points the four lines stand closer,** so that the menu fits a window 667 points high. One 568 points high, or text set larger, scrolls.
- **Light mode has the same layout.** Every colour comes from the palette.
