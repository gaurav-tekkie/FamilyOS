# Legacy release

This is the rule for when a missed check-in may eventually let someone read a Legacy item. A missed check-in starts verification. It never shares a record by itself.

The screens for preparing and reviewing a plan are described in `docs/legacy-user-experience-blueprint.md`. Automated release stays off until `LEGACY_RELEASE_AUTOMATION=true`. While that variable is unset, the monitor does not move a plan forward, and the Legacy tab says automated release is not active.

## What already existed

The app stored a family check-in time, a Legacy rule (`inactivityDays`, `requiredApprovals`, `ownerReleaseEnabled`, and `ACTIVE`, `PAUSED`, or `DISABLED`), trusted-helper marks on `family_members.is_executor`, and a manual `is_released` flag on secure notes.

None of those settings watched the clock. A rule saved as `ACTIVE` was treated as released, so an executor could read a document whose visibility was `LEGACY` immediately. A released secure note was readable by every household member, not by one recipient. There was no approval record, no per-item recipient list, and no background job.

Family instructions are unchanged. They stay visible to the household. A private record stays private unless the owner names a Legacy recipient and a verified release later grants that person read-only access.

## What a release can include

Each adult household member with their own account can keep a personal Legacy plan. A release can include only records that plan author created, and only when a recipient with an active account was named:

- A document or account the plan author created, when rows exist in `legacy_item_recipients`. Everyday visibility stays `PRIVATE`, `SHARED`, or `HOUSEHOLD`.
- A secure instruction, using its recipient and any extra rows in `legacy_item_recipients`.

A private bank account with no recipient row is not included. A household or shared record keeps its everyday sharing when it is prepared for Legacy.

The people who can receive a released item are the named recipients. A spouse, Owner, Full Access member, or trusted helper does not receive it unless that item names them. Each plan stores its own trusted helpers in `legacy_plan_helpers`. A helper needs their own login and cannot be the plan author. An older household-owner plan with no saved helper rows still reads `is_executor` members. One person can approve once. A second profile for the same login does not count as a second helper. Owner or Full Access does not count as an approval. The plan author cannot be marked as their own trusted helper. One adult cannot view or change another adult's plan, recipients, helpers, or check-in rule.

A plan can be saved with no trusted helpers, one trusted helper, or more. Saving it does not share anything. The Legacy screen calls that plan Needs helpers, Prepared, or Ready for verification. Ready for verification means two or more eligible helpers are selected. It does not mean a release will run.

Verified automatic release can operate only when at least two distinct eligible helpers are still available, the saved approval count is at least two and not higher than that helper count, every designated recipient is still eligible, the plan is active, owner contact has been confirmed, and `LEGACY_RELEASE_AUTOMATION=true`. Those checks run again immediately before any grant. A helper who becomes ineligible, or who leaves, puts an open attempt on hold. Stored approvals do not replace the missing helper. Nothing picks a replacement helper.

Someone outside the household cannot be a trusted helper yet. A future external helper would need their own verified account and an explicit acceptance, without a household membership, vault access, or recipient access being created for them. That design is not built. A family profile with no login does not count, including when `is_verified` is set.

## Clock

The release clock is `legacy_release_rules.last_owner_check_in_at`, written by the server. The phone clock is ignored.

The Legacy tab check-in, and that plan author's Family tab check-in when nothing is pending, move that person's timestamp. Another member's Family tab check-in does not move it. While a verification is open, the plan author must enter their password on the Legacy tab. That cancels the open case and moves the timestamp. A password-free Family tab check-in does not cancel it.

The missed-check-in point is that timestamp plus `inactivityDays`. Grace is 72 hours. After the required approvals, the owner has another 48 hours. Both waits use server time.

## States

The plan switch stays `ACTIVE`, `PAUSED`, or `DISABLED`. The verification case is separate.

| State | Meaning |
| --- | --- |
| `GRACE_PERIOD` | The check-in is overdue. The owner is notified. Nothing is shared. |
| `AWAITING_HELPER_APPROVAL` | Each eligible helper has one request. Nothing is shared. |
| `FINAL_NOTICE` | Enough valid approvals exist. The owner can still cancel for 48 hours. |
| `RELEASED` | Grants were written for the snapshotted items whose recipients are still active members. |
| `CANCELLED` | The owner checked in, cancelled, or turned the plan off. This cannot become `RELEASED`. |
| `EXPIRED` | The helper requests ended without enough approvals. |
| `ON_HOLD` | The attempt is blocked. A trusted helper disputed it, owner contact was not confirmed, or there are not enough eligible helpers. It does not continue on its own. The owner can check in and cancel it. A new release needs a new missed check-in and fresh approvals. |

`CHECK_IN_OVERDUE` is recorded by opening `GRACE_PERIOD`. It is not a state the case sits in.

A case snapshots the designated items and the required approval count when it opens. Later edits do not add recipients or lower the approval count for that case. Changing the recipient list while a case is open does not rewrite that snapshot, does not restart verification, and does not authorize the new list. The owner is told once that this check-in still uses the earlier list. Pausing or turning the plan off cancels an open case.

A new case for the same check-in timestamp is not opened after a cancel, release, expiry, or hold. The owner has to check in again, then miss that new check-in.

## Access

`canViewDocument()` allows a record when the actor is the owner, when everyday sharing already allows it, or when `legacyGrant` is true. That flag is true only for an unrevoked `legacy_release_grants` row whose recipient is still an active member of that household. A grant adds read-only access. It does not change everyday visibility, and it does not allow editing. The same grant is the only way someone other than the author can read a secure instruction. Titles of notes they cannot read are not returned. Ask uses the same filter. Family instructions and the emergency roster are not filled from secure notes.

Released access is read-only. Grants do not allow editing, resharing, deleting, or changing the owner.

Leaving the household revokes that person's grants and invalidates their pending helper requests. If too few helpers remain, the open case goes `ON_HOLD`. If the departing person is the plan author, their household rule is disabled, open verification is cancelled, grants issued through that plan are revoked, and a paused personal plan is created without helpers, recipients, grants, or cases. Rejoining within 30 days, or after 30 days, does not recreate the grant and does not reactivate the old rule. Archiving a member, deleting their account, or making them inactive removes them from new releases because the grant check requires an active membership and a live login. Assignments are not moved to another member when ownership transfers.

## Recipients

The household owner, a trusted helper, and a Legacy recipient are different roles. A trusted helper can approve a check-in. That approval does not let them read an item unless the item names them.

A file kept on an account uses that account's recipients. The Legacy list shows the account once, including its file, and stores one recipient list on the account. An older recipient row or release grant stored on the file itself does not open the file. Those rows are left in place. A document that is not attached to an account is chosen on its own. The owner chooses recipients on the Legacy tab under "Who Can Access What". Saving does not share the item and does not change everyday visibility. A private, shared, or household record can be prepared. The recipient list is the Legacy designation. No ordinary share permission is created or removed. No grant is written until a verified release finishes. After that grant, a named recipient can read the item even if everyday sharing would not allow it. Records that were rewritten to `LEGACY` by the earlier rule are restored to `PRIVATE`, because that rewrite only ever started from a private record.

An eligible recipient is an active household member with their own login, other than the owner. A child (relationship `CHILD`, or a date of birth under 18) is shown as unavailable and cannot be saved. A profile with no login, a deleted login, or a deleted member cannot be saved. The unused `family_members.is_verified` flag is not the check. The same person cannot be saved twice for one item. Removing one person leaves the others in place.

Item labels on that screen are Needs recipient, Ready, Verification pending, Released, and Not shared. Ready means people are saved and the item is still private. Released means each saved person has an active grant.

After a release, adding someone new does not give them the earlier approval. They wait for a later check-in. Removing someone who already has a grant sets `revokedAt` on that grant. A file they already downloaded cannot be recalled.

`backend/src/legacy-recipients.integration.test.ts` covers one recipient, two recipients, removing one, an unconfirmed selection, a change during verification, a secure note, a helper who is not a recipient, a direct download, Ask, a duplicate selection, and leave plus rejoin.

## Release safety

These rules override any older sentence that let a release continue without confirmed owner contact, or that refused a dispute during the final 48 hours.

### Owner contact

A missed check-in still opens the 72-hour grace period. The owner is not treated as contacted just because an in-app row exists. Each attempt is stored in `legacy_notification_attempts` with a purpose, channel, status, failure reason, attempt number, and time.

The only channel the API writes is `IN_APP`. That write is `UNCONFIRMED`. The release service never marks it `DELIVERED`. `FAILED` means delivery was not confirmed. An unknown or unconfirmed status does not count as success. Reading the notice is not required.

Helper review starts only when the grace-period owner attempt has status `DELIVERED`. Release starts only when that attempt and the final-notice owner attempt are both `DELIVERED`. Otherwise the case goes `ON_HOLD` with the reason "Owner contact could not be confirmed". A later confirmation does not resume that attempt. A repeated worker pass does not open another case for the same check-in, and it does not add another failure row after the hold.

There is no push, SMS, or email channel. Until one of those can record `DELIVERED`, an automated run stops at the hold. Tests that need to walk past the hold update a row to `DELIVERED` themselves. That update is not an API route.

### Disputes

An assigned trusted helper can dispute while the case is `AWAITING_HELPER_APPROVAL` or `FINAL_NOTICE`, until the release update has committed. A dispute during helper review still has to be on time. A dispute during the final 48 hours is accepted even if that helper already approved.

The dispute and the release take the same database lock and change the case only while it is still in a pre-release state. If the dispute commits first, the case is `ON_HOLD`, pending requests are invalidated, and no grant is written. If the release commits first, the dispute is rejected with "This release was already completed" and existing grants are left as they are. The API does not describe that rejection as if the dispute stopped the release.

Approvals already stored do not clear a dispute. The helper who disputed cannot approve the same attempt afterwards, and cannot withdraw the dispute. The worker does not move `ON_HOLD` forward. The owner can check in with a password and cancel it. Starting again requires a new check-in that is then missed, and new helper approvals.

## Monitor

`backend/src/server.ts` starts a one-minute loop. Each pass takes a Postgres advisory lock, then advances each active plan inside a transaction. Releasing uses `UPDATE ... WHERE state = 'FINAL_NOTICE'`, so a second pass cannot grant the same case twice. A dispute uses the same lock and updates the case only while it is still `AWAITING_HELPER_APPROVAL` or `FINAL_NOTICE`.

Notices are rows in the in-app `notifications` table, plus one attempt row. A saved notice is not delivery. Each Legacy notice uses a unique dedupe key and does not include document names or note text. Creating the notice and the attempt is in the same database transaction as the state change, so a failed insert rolls the change back. A failed pass is logged and tried on the next minute. Restarting the API continues from the stored state. It does not turn a held case into a release.

The loop does nothing unless `LEGACY_RELEASE_AUTOMATION=true`. Leave that variable unset.

## Sensitive actions

Saving, replacing, or removing recipients requires the account password. Check-in that cancels a pending case, cancellation, helper approval, helper dispute, and a manual note release also require that password. Those attempts are limited to eight in fifteen minutes. There is no link that grants access by itself. A helper must be signed in as the person the request was created for.

## Tests

`backend/src/legacy-release.integration.test.ts` drives the clock on `familyos_test`. It covers a missed check-in with no release, a grace-period check-in, one approval of two, a full release to the named recipient only, a private account that stays private, a second worker pass, cancellation, leave and rejoin, an expired approval, a check-in racing the release, and a second evaluation during grace.

## Enabling it

1. Apply `20261217194500_legacy_verification` and `20261218143000_legacy_contact_attempts` with `npx prisma migrate deploy` from `backend`. Do not reset the database.
2. Restart the API so it loads this code.
3. Leave `LEGACY_RELEASE_AUTOMATION` unset.

Do not set `LEGACY_RELEASE_AUTOMATION=true` until a verified owner-contact channel exists, failed delivery has been tested on that channel, disputes during the final window have been retested, and the release tests still pass. Until then, no missed check-in shares anything.

## Accidental dispute reports

A helper still raises a concern through the existing dispute API. That dispute immediately sets the case `ON_HOLD`. The helper screen asks for confirmation before that API is called. Going back submits nothing.

After the dispute is recorded, only the helper who disputed can report that the concern was accidental. The report is stored in `legacy_dispute_corrections`. The original request stays `DISPUTED`. The case stays `ON_HOLD`. No grant is written. A repeated report by the same helper returns the existing correction. Another helper cannot file it.

No reviewer role is authorized yet. The household owner, another helper, and any other member cannot review, acknowledge, or close the correction. A review attempt is rejected and audited. Review statuses beyond `MISTAKE_REPORTED` are reserved and are not applied by the API.

Acknowledging a mistake, if that review is later authorized, must not resume the original case. The owner can still cancel the held case by checking in with a password. A later release needs a new missed check-in, fresh owner-contact confirmation, and fresh helper responses. The restart is not automatic. `LEGACY_RELEASE_AUTOMATION` stays unset.

Proposed reviewer, not enabled: a person outside the disputing helper and outside the plan author, with an explicit product decision, could later move a correction from `MISTAKE_REPORTED` to `UNDER_REVIEW` and then to `MISTAKE_ACKNOWLEDGED`, `CONCERN_UNRESOLVED`, or `REVIEW_CLOSED`. That review would still leave the original case blocked.
