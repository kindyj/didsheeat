# No hold list

Issue #160.

## Decided by Josh (2026-12-28)

- **"Stop holding for me. I want this project managed unattended."**
- Asked how far to remove the hold list, he chose **"Remove every hold"**: the manager deploys every waiting merge once CI, the site's health and the script's own refusals pass. A migration still waits for a recent backup, which waits on no one.
- Asked whether this changes the issues that wait on him, he chose **"Deploys only"**: design decisions and hands-on actions stay his.

## What follows from it

- **It replaces "and the hold list below allows it" in [`0008-unattended-deploys.md`](0008-unattended-deploys.md).** The rest of that decision stands.
- **No changed file makes a deploy wait for the owner.** That includes the deploy scripts, `azure/`, `server/src/settings.ts`, the backups and the "Unattended deploys" section itself.
- **A change to the schema or the opening of the database waits for a recent backup,** asked with the check as it is at the live commit, as a condition in [`hosting.md`](../hosting.md#unattended-deploys).
- **The owner sets a new or changed setting on the host before the code that reads it merges.**
- **The manager still never restarts the app, rolls back or changes a setting or a host resource.** A merge that needs a setting or a resource the host lacks is deployed all the same; if the deploy then fails, "After a failed deploy" applies.
- **The section is still read at the commit that is live,** so this change counts from the deploy that carries it. That deploy is judged by the section as it was, with its hold list, and so is the owner's.
