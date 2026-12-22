# How the screens look and save

## Decided by Josh (2026-12-22)

- **"First version ship online-only."** An entry is saved when the server answers. The offline outbox (#43) comes later.
- **"All apps we dev should be dark mode by default with a light mode in the settings/options."** The app is dark on the website and the iPhone whatever the device is set to, until the caregiver chooses light in Settings.

## How that is built

- **A form keeps what was typed until the server has it.** It makes the entry's id once, so trying again cannot log a second entry, and the outbox can go underneath without changing the forms.
- **A timer or a diaper that could not be saved is sent again with the instant it was pressed,** not the instant it got through.
- **So is a stop: the instant it was first pressed is kept for a retry of that same stop, whatever went wrong.** It lasts while the timer is on the screen, and anything that shows the feeding went on drops it: a switch of sides pressed here, even one that fails, a change by another caregiver, or "Keep it running". A pumping timer follows the same rule, with no side to switch.
- **A pumping timer is stopped before its amounts are asked for.** The stop writes the pumping and would replace one saved earlier under the timer's id. The amounts can wait: home offers to add them for as long as the last pumping has none.
- **Home logs a diaper in one press, with no question.** The day is where its time, kind or note is changed, or where it is deleted.
- **A screen reads again every 30 seconds while it is looked at,** and when it is opened or returned to. That is how a timer started on one device shows on another.
- **A save compares the server's answer with what it sent.** The server keeps the newest change, so a different answer means another caregiver's change won, and the form says so.
- **An amount in ounces is shown as it was typed.** What is stored is whole millilitres, and one of them covers several hundredths of an ounce. The number shown is the nearest tenth of an ounce that stands for the stored amount, else the nearest quarter, else the hundredth. A day's total is that of its one bottle, or for several bottles the nearest tenth. The two sides of a pumping are added up the same way.
- **A weight in pounds and ounces is shown as it was typed, by the same rule.** What is stored is whole grams. The ounces shown are the nearest tenth that stands for the stored weight, else the nearest quarter, else the hundredth, and they are rounded before the pounds are taken out, so they never read 16. Kilograms are shown to the gram.
- **Freezing all of a pumping is taken as all of it.** Each side is rounded to a millilitre, so in ounces the whole can come out one millilitre more than the sides, which the server would refuse.
- **Every colour comes from `client/src/theme/palettes.ts`,** and a test checks that its words can be read in both themes. Three places outside React hold the dark ground too: `client/public/index.html`, and the launch screen and `userInterfaceStyle` in `client/app.json`. A test compares them with the palette.
- **A pumping is shown whichever baby is looked at,** on home and in the day, because it belongs to the household.
- **The theme, the units and the baby last switched to are kept on the device,** not in the household.
- **A time typed without am or pm is refused,** unless it can only be a 24-hour time. Half a day's error in a feeding would go unnoticed.
