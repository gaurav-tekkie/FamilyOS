# Legacy notification and dispute audit

Audit date: 18 December 2026. Automatic release stayed off. Tests used synthetic households on `familyos_test` and a controlled clock. No phone, push service, SMS, or email was contacted.

The Legacy module is not production-ready. Automatic release stays off. A plan may be saved with any number of trusted helpers. Verified release still requires two distinct eligible helpers and two approvals, checked again before any grant.

On 18 December 2026 the product rules changed. A required owner notice now blocks release until a verified channel records delivery. An in-app row is `UNCONFIRMED` and does not count. A trusted helper can dispute through the final 48 hours, and that dispute stops the current attempt. The attempt does not resume. The findings below that say otherwise are the earlier audit and are superseded by `docs/legacy-release-blueprint.md`.

## Executive summary

What works:

- A missed check-in writes one in-app notice for the owner and releases nothing.
- Choosing a recipient does not notify that person.
- Helper requests, the final window, cancellation, and a completed release each write one generic in-app notice. The text does not name documents.
- A helper dispute while requests are still open sets `ON_HOLD`. The worker does not release, including when it runs again long after the final window.
- Two approvals do not override a dispute that is recorded before the case leaves helper review.
- A second dispute, a dispute from the wrong person, a dispute on an expired request, and an approval after the hold are rejected.
- The owner can cancel a held case with a password check-in. Nothing is granted.
- Repeating the worker does not create a second copy of the same notice or a second release.

What was broken: nothing in the dispute or notice path failed these tests. No application code was changed.

What remains unverified: whether a person actually sees a notice on a phone. There is no push, SMS, or email channel.

## Notification infrastructure

| Question | Finding |
| --- | --- |
| Stored in PostgreSQL | Yes. Table `notifications`. Legacy rows use type `SYSTEM`, title `Legacy plan`, and `related_entity_type = legacy_case`. |
| Shown in the app | Yes, through `GET /api/v1/notifications` for the signed-in user. `is_read` starts false. Marking read is a separate action. |
| Push | Not implemented. |
| SMS | Not implemented. |
| Email | Not implemented. |
| Created vs delivered vs read | A row means created. Nothing records delivery to a device. `is_read` means the user opened it in the app, not that a push arrived. |
| Retry | No delivery retry. The same Legacy event is not inserted twice because `legacy_release_events.dedupe_key` is unique. If that insert hits a duplicate, the notice is skipped. |
| Failure tracking | No attempt id, delivery status, failure reason, or retry count. If the insert throws, the surrounding transaction rolls the state change back with it. |
| Recipient | `notifications.user_id` is the owner, the helper, or the released recipient. The route returns only the signed-in user's rows. |
| Acknowledgement | `is_read` only. It is not a release condition. |

The product rule now requires confirmed delivery before helper review and before release. The in-app channel cannot confirm delivery, so an automated case goes `ON_HOLD` with "Owner contact could not be confirmed". That hold does not resume if a row is marked delivered later. Push, SMS, and email still do not exist. Phone delivery remains **NOT VERIFIED**.

## Notification audit

| Event | Trigger | Channel | Recipient | Mechanism | Retry | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Missed check-in | Case opens in `GRACE_PERIOD` | In-app row | Owner | `notifyOnce`, key `legacy-grace` | Duplicate key skips a second row | PASS. No grant. |
| Grace reminder / Check In | Same notice. The Legacy tab already asks for a password check-in while a case is open. | In-app | Owner | Same row | Same | PASS for the row. The Check In control was not re-clicked in this audit; cancellation by check-in is covered below. |
| Helpers asked | Grace ends | In-app | Each trusted helper, and the owner | Keys `legacy-helper:{userId}` and `legacy-helpers-contacted` | Dedupe per case | PASS. Text says no documents are included. |
| One helper confirms | `APPROVE` while `AWAITING_HELPER_APPROVAL` | In-app | Owner | Key `legacy-approval:{userId}` | One per helper | PASS by code. The dispute tests approve without asserting this sentence. |
| Final window | Required approvals reached | In-app | Owner | Key `legacy-final` | One | PASS. Grants still 0. Text does not name the document. |
| Release completed | `FINAL_NOTICE` ends | In-app | Owner and each granted recipient | Keys `legacy-released-owner` and `legacy-recipient:{userId}` | One. A second worker pass does not add another grant or another recipient notice. | PASS in `releases once when the worker runs twice` |
| Recipient chosen | Owner saves recipients | None, unless a case is already open | Owner only, and only then | Key `legacy-recipients-changed` | One per open case | PASS. Parul's notice count does not change when she is selected before a case exists. |
| Request cancelled | Owner check-in or cancel | In-app | Owner and each helper who had a request | Keys `legacy-cancel:*` and `legacy-cancel-helper:{userId}` | One | PASS on a held case |
| Request expired | `expiresAt` is past | No new notice on the rejected response. The worker later writes an expiry notice if not enough approvals remain. | Owner, when the worker expires the case | Key `legacy-expired` | One | PASS that the late dispute is rejected and no grant is written. The expiry notice itself was not asserted in this file. |
| Dispute | Helper disputes an open request | In-app | Owner | Key `legacy-hold` | One | PASS. State becomes `ON_HOLD`. |
| Device offline, phone off, app closed, bad push token, provider down | No external send exists | None | — | — | — | NOT VERIFIED. There is nothing to fail or retry outside the database. |
| API restart | State is stored on the case | — | — | The monitor no-ops while automation is unset. A later test-clock evaluation continues the stored state. | — | PASS for the grace-period case staying in place. A live multi-hour restart was not soaked. |

Release timing is not shortened when a notice row is written. A missing read flag does not count as delivery, and it also does not block release. That second part is the policy gap above.

## Dispute audit

| Scenario | Start | Action | Actual transition | Expected from the blueprint | Result | Fix |
| --- | --- | --- | --- | --- | --- | --- |
| One helper disputes | `AWAITING_HELPER_APPROVAL`, one approval already stored | Second helper disputes with password | `ON_HOLD`, reason "A trusted helper disputed the request" | Hold. No disclosure. | PASS | None |
| Worker during the hold | `ON_HOLD` | Evaluate at the final time and again a day later | Stays `ON_HOLD`. Grant count 0. Parul cannot list the document. | Hold does not continue on its own. | PASS | None |
| Two approvals, then a dispute before the worker leaves helper review | Three helpers, two required, still `AWAITING_HELPER_APPROVAL` | Third helper disputes after two approvals | Worker sets `ON_HOLD` because a disputed request is checked before the approval count. Grants 0. | Hold. Approvals do not override the dispute. | PASS | None |
| Dispute after the final window has started | `FINAL_NOTICE` | A helper who already approved disputes | `ON_HOLD`. Grants stay 0. A later worker pass still grants nothing. | A dispute is accepted until the release is committed. The attempt does not resume. | Covered by the dispute tests after the rule change. | Accepted during `FINAL_NOTICE`. |
| Duplicate dispute | `ON_HOLD`, request already `DISPUTED` | Same helper disputes again | Rejected. State stays `ON_HOLD`. | No second state change. | PASS | None |
| Unauthorized dispute | Another member posts the helper's request id | HTTP 404 | No state change. | Rejected. | PASS | None |
| Expired request | `expiresAt` moved before the attempt | Dispute | Rejected as expired. Case stays `AWAITING_HELPER_APPROVAL`. Grants 0. | Expired response rejected. | PASS | None |
| Approval after dispute | `ON_HOLD` | The helper who approved tries to approve again | Rejected: "no longer open". | Cannot override the hold. | PASS | None |
| Owner cancels the hold | `ON_HOLD` | Password check-in | `CANCELLED`. Helpers get the cancellation notice. A later worker still grants nothing. | Owner can cancel. | PASS | None |
| Unresolved dispute | `ON_HOLD` with no further action | Worker only | Stays held. No grant. | Must stay blocked until an authorized resolution exists. | PASS | None |

Who can resolve a dispute today: the owner can cancel the verification by checking in with a password, or by pausing or turning the plan off. That ends the case. It does not resume it.

Not defined, and not implemented:

- A helper cannot withdraw a dispute.
- Nobody can mark a dispute resolved and continue the same case.
- A new case for the same check-in time is not opened after a hold. The owner must check in, then miss that new check-in.

The later rule decides this. A dispute cancels the current attempt. It cannot resume, and stored approvals cannot restart it. The owner can cancel it by checking in. A later release requires a new missed check-in and new helper approvals. There is no separate resolver and no helper withdrawal.

## Worker safety

`advanceCase` does not move `ON_HOLD`. `releaseCase` runs only from `FINAL_NOTICE`, and it rechecks for any `DISPUTED` request and for the approval count before writing grants. The update is conditional on `state = FINAL_NOTICE`, so a second pass cannot grant again. The monitor uses server time and does nothing unless `LEGACY_RELEASE_AUTOMATION` is exactly `true`. That variable was not set for this audit.

## Tests

| Group | Executed | Passed | Failed | Skipped |
| --- | --- | --- | --- | --- |
| Notices and disputes (`legacy-dispute.integration.test.ts`) | 7 | 7 | 0 | 0 |
| Legacy release | 10 | 10 | 0 | 0 |
| Legacy recipients | 7 | 7 | 0 | 0 |
| Vault access | 3 | 3 | 0 | 0 |
| Document archive | 2 | 2 | 0 | 0 |
| Asset and document archive | 1 | 1 | 0 | 0 |
| Household, leave, and rejoin | 35 | 35 | 0 | 0 |
| Total in this run | 65 | 65 | 0 | 0 |

No test was skipped. These are the integration files under `backend/src`. They do not include a real device.

A later run added `legacy-prepared.integration.test.ts` (14 tests). The combined Legacy, vault, archive, and household run was 79 passed, 0 failed. Automatic release stayed off.

## Files changed

- `backend/src/modules/legacy/legacy-release.service.ts` — owner-contact gate, dispute through the final window, and attempt records.
- `backend/prisma/schema.prisma` and `backend/prisma/migrations/20261218143000_legacy_contact_attempts` — `legacy_notification_attempts`.
- `backend/src/legacy-dispute.integration.test.ts`, `backend/src/legacy-release.integration.test.ts`, `backend/src/legacy-recipients.integration.test.ts` — the new gates and a simulated delivery confirmation.
- `app/(tabs)/legacy.tsx` — a helper can dispute during the final window.
- `docs/legacy-release-blueprint.md` — the three safety rules.

No historical rows were deleted. The release service still never writes `DELIVERED` for an in-app attempt.

## Production blockers

- In-app creation is not phone delivery. Push, SMS, and email do not exist. A closed app or a switched-off phone receives nothing until the person opens Family OS and loads notices.
- The blueprint does not say that a failed or unread notice must stop a release. Deciding that is a product rule, not something this audit invented.
- How to resolve a dispute and continue, rather than cancel, is **BLOCKED: Business Rule Required**.
- `LEGACY_RELEASE_AUTOMATION` must stay unset.
- A file already downloaded still cannot be recalled.
- This audit did not re-test account-attachment inheritance beyond the recipient suite that was already green in the same run.

## Recommendation

Keep automatic release disabled. In-app notices are recorded as unconfirmed, and unconfirmed contact now stops the attempt. A real delivery channel is still missing, so phone delivery is not verified. A disputed attempt stays blocked. Do not call the module production-ready because these tests passed.
