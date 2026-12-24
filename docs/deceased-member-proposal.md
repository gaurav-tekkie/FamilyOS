# Deceased member proposal

This is a design for review. It is not implemented. No one is marked deceased by this document.

## Current state

The membership blueprint describes a deceased member. The current schema has no deceased status. Archive hides a profile. Personal Legacy release still requires the existing verification rules. Automatic release stays off.

## Proposed rules

1. Only the household Owner, or a Full Access member with the Owner's confirmation, may file a death report.
2. The report stays unverified until a second eligible adult confirms it, or until an agreed documentary check is recorded. An in-app notice is not verification.
3. The member remains in the family tree, marked deceased, with the account disabled for sign-in after verification.
4. Personal records stay owned by that person. They are not transferred to the reporter.
5. Existing personal Legacy rules still apply. A death report does not itself grant recipients access.
6. Everyday vault visibility does not change because someone died. Helpers and Full Access do not gain private-record access from the report.
7. A dispute or an unverified report blocks any Legacy step that would disclose information.
8. An incorrect report can be reversed by the Owner before verification, and after verification only through a recorded correction that restores sign-in if the account still exists.
9. Guardianship and household ownership do not transfer automatically. If the deceased person was Owner, ownership transfer remains a separate explicit action by a living Owner, or a reviewed succession if no Owner remains.
10. Every report, confirmation, dispute, reversal, and access attempt is written to the family audit log without document names or note text.

## Out of scope until approved

- Automatic Legacy release
- Automatic ownership transfer
- Disclosure of confidential notes
- Marking anyone deceased from a missed check-in alone
