# Unattended deploys

Issue #91.

## Decided by Josh (2026-12-25)

- **"Deploys run unattended. The daily manager deploys any merge that is waiting, once its health checks pass and the hold list below allows it; a run that merged nothing may still deploy."**
- **"After a failed deploy the manager pages Josh, reads the deploy logs, fixes the cause through a normal reviewed pull request and deploys again. It may retry once when the host did not answer. It never restarts the app, rolls back or changes a setting."**
- **"What is live is read from the deployed commit and its ancestry, never from timestamps."**
- **"a worker may add a package the issue cannot be done without, the pull request then needs two independent reviews, and its body gives the package name, maintainer, last publish date and known vulnerabilities."**

## What follows from it

- **It replaces the sentence "Ask the owner before every deploy. No deploy runs unattended." in `CLAUDE.md`.**
- **For a package an issue cannot be done without, it replaces "dependency adds need your approval" in D3 of [`0001-architecture.md`](0001-architecture.md).**
- **The conditions are in [`hosting.md`](../hosting.md#unattended-deploys),** under "Unattended deploys".
- **The hold list is gone since 2026-12-28:** [`0018-no-hold-list.md`](0018-no-hold-list.md).
- **Every other deploy still needs the owner's approval.**
