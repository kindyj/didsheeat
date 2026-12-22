Closes #

## What changed

## Checks run

- [ ] `npm test`
- [ ] `npm run typecheck`
- [ ] `npm run lint`
- [ ] `npm run build:web`

## Review checklist

- [ ] **Correctness:** it does what the linked issue asks, including at the edges: empty, repeated, offline, across midnight.
- [ ] **Security:** input is parsed at the boundary, every query on a household's data filters by household, and nothing secret or personal is in the change or in this text. A weakness goes to the private register, never here.
- [ ] **Architecture:** the code sits in its feature's folder, I/O goes through the ports, API shapes come from `shared/`, and names match `GLOSSARY.md`.
- [ ] **Testing:** the tests were written first and would fail without the change.
- [ ] **Debt:** no workaround, dead code or unapproved dependency. Follow-ups are filed as issues.
- [ ] **Second review:** needed if this touches `auth/`, account deletion, household isolation, `azure/` or `scripts/deploy*`. Say so here.
