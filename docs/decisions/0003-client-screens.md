# How the screens look and save

## Decided by Josh (2026-12-22)

- **"First version ship online-only."** An entry is saved when the server answers. The offline outbox (#43) comes later.
- **"All apps we dev should be dark mode by default with a light mode in the settings/options."** The app is dark on the website and the iPhone whatever the device is set to, until the caregiver chooses light in Settings.

## How that is built

- **A form keeps what was typed until the server has it.** It makes the entry's id once, so trying again cannot log a second entry, and the outbox can go underneath without changing the forms.
- **A breast timer that could not be started is sent again with the instant it was pressed,** not the instant it got through.
- **So is a stop: the instant it was first pressed is kept for a retry of that same stop, whatever went wrong.** It lasts while the timer is on the screen, and anything that shows the feeding went on drops it: a switch of sides pressed here, even one that fails, a change by another caregiver, or "Keep it running".
- **A screen reads again every 30 seconds while it is looked at,** and when it is opened or returned to. That is how a timer started on one device shows on another.
- **A save compares the server's answer with what it sent.** The server keeps the newest change, so a different answer means another caregiver's change won, and the form says so.
- **An amount in ounces is shown as it was typed.** What is stored is whole millilitres, and one of them covers several hundredths of an ounce. The number shown is the nearest tenth of an ounce that stands for the stored amount, else the nearest quarter, else the hundredth. A day's total is that of its one bottle, or for several bottles the nearest tenth.
- **Every colour comes from `client/src/theme/palettes.ts`,** and a test checks that its words can be read in both themes. Three places outside React hold the dark ground too: `client/public/index.html`, and the launch screen and `userInterfaceStyle` in `client/app.json`. A test compares them with the palette.
- **The theme, the units and the baby last switched to are kept on the device,** not in the household.
- **A time typed without am or pm is refused,** unless it can only be a 24-hour time. Half a day's error in a feeding would go unnoticed.
