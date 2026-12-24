# Legacy user experience

Historical setup wording. Current setup rules are in `docs/legacy-user-experience-blueprint-v2.md`.

Legacy is a guided preparation flow and, after a plan is saved, a simple dashboard. It does not share records by itself. The release rules stay in `docs/legacy-release-blueprint.md`.

## Screen flow

1. Welcome, on the Legacy tab, when this adult has not saved a plan and has no existing recipients or check-in rule.
2. Choose records. Records this person created are grouped by bank account, insurance, loan, property, document, secure instruction, and other, including records that are already shared. An attached file stays on its account. Saving Legacy recipients does not change everyday sharing.
3. Secure instructions. Existing notes can be included. A new note can be written. Passwords should not be entered here. Creating a note does not share it.
4. Recipients. The existing Choose Recipients screen saves the people for each selected item. Saving requires the owner's password and does not grant access.
5. Trusted helpers. Zero or one helper can be saved. Two eligible helpers are needed before verified release can operate. Someone outside the household cannot be added.
6. Check-in. The owner chooses how many days count as a missed check-in. The 72-hour grace, helper approvals, 48-hour cancellation window, contact confirmation, and disputes stay in the expandable details.
7. Review.
8. Completeness. Items with no recipient and no Keep Private choice are listed. The owner can go back, mark them Keep Private, or finish without deciding.
9. Save. The plan is marked confirmed. If no check-in rule exists yet, one is saved with 10 days and two required approvals. Nothing is granted.

After that, the Legacy tab is the dashboard: status, check-in, review, and update.

## Saved states

`legacy_plan_setups` stores the step, the selected item ids, and the confirmation time for that plan author. `legacy_item_exclusions` stores Keep Private choices for that author only. `legacy_release_rules` stores one check-in rule per author. `legacy_plan_helpers` stores that author's trusted helpers. Recipients stay on the records that author created.

A plan that is confirmed, or that already had a rule or recipients, opens on the dashboard so an older plan is not thrown away. Prepared means the plan is saved. Ready for verification means two eligible helpers and two required approvals are in place. Neither means automatic release is on. The dashboard says automatic release is active only when `LEGACY_RELEASE_AUTOMATION=true` and the server release checks pass. That flag stays unset.

## Completeness

Eligible items are the owner's private or Legacy records. An attached file is not a separate item. Prepared means at least one recipient is saved. Remaining items are eligible records with no recipient and no Keep Private row. A later new record appears in a future review. A Keep Private record is not listed again until the owner chooses it.

## What moved off the main screen

Family guidance, secure-instruction review, recipient editing, helper changes, check-in preference, pause, nominees, and a plan author's share of a named secure instruction are on Review My Plan and Update My Plan. Nominee details are still edited on the account in Vault. Helper confirm and dispute stay on the Legacy tab when a request is waiting. Check-in still uses the password when a verification is open. Each eligible adult sees only their own setup flow. A helper request can still appear for the signed-in helper.
