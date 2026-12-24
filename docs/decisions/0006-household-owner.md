# The owner of a household

Issue #35.

## Decided by Josh (2026-12-22)

- **"Owner role, passed on deliberately".** This replaces the rule from #3 that the longest-standing caregiver removes others and that any caregiver invites.
- **"Exactly one caregiver in a household is the owner."** It is the one who creates it.
- **"Only the owner can invite people and remove people."**
- **"The owner can hand the role to another caregiver in the household, and must do so before leaving or deleting their account while others remain (the request is refused until they do)."**
- **"A caregiver who accepts an invitation joins as an ordinary caregiver; one who leaves or is removed becomes the owner of their fresh household."**

## How that is built

- **The owner is a column, `caregivers.is_owner`,** and an index allows one for each household. That there is always one is kept by `moveCaregiver`, `handOver` and the check before an account is deleted, and the tests look for a household without one after every route.
- **A household that existed before has its longest-standing caregiver as the owner.**
- **Accepting an invitation to another household is leaving the present one,** so an owner with others in theirs hands over first.
- **An owner who has not handed over gets 403, not 409.** To the screen for accepting an invitation, 409 asks to confirm deleting a household.
- **Only the owner's invitations stand.** Handing over ends the ones sent before it, and so did the migration for those another caregiver had sent. The new owner invites again.
- **Who the owner is, is read inside the transaction that makes the change.**
