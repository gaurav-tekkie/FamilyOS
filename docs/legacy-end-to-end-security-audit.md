# Legacy end-to-end security audit

Historical audit evidence from 18 December 2026. Later release rules are in `docs/legacy-release-blueprint.md` and `docs/legacy-release-notes.md`.

Audit date: 18 December 2026. Automated release stayed off. Tests used synthetic households on `familyos_test`. The live development database was queried read-only for attachment assignments. No historical rows were deleted or merged.

This module is not production-ready. The security checks below passed on the test database. Real notification delivery, a live multi-day monitor run, and a helper dispute were not verified on a device.

## Executive summary

An Axis account and a statement filed on that account now share one recipient list. The statement is not a second choice on the Legacy screen. An older recipient row or release grant stored on that statement cannot open the file or the account. Access to the file follows access to the account.

Preparing recipients still does not share anything. A verified release, driven by a test clock, grants access only to the named people and only for designated items. Ordinary private records stay private. Cancellation, a single approval when two are required, an expired approval, a check-in racing the release, and a second worker pass behaved as specified.

`LEGACY_RELEASE_AUTOMATION` is not set. The monitor does nothing unless that variable is exactly `true`.

## Account and attached file

| Feature | Files / routes | Expected | Actual | Test | Result | Defect | Fix | Remaining risk |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| One Legacy row | `recipientCatalog`, Legacy tab | Axis account once, with "Includes its attached file" | The account row carries that note. The statement is omitted from the catalog. | `keeps one recipient list for an account and the file kept on it` | PASS | None | Label aligned to the expected sentence | Reload the app to see the new note |
| One recipient list | `replaceRecipients` | Choosing Parul on the account covers the statement | One `legacy_item_recipients` row, on the account. The statement is marked Legacy and is not given its own row. | Same test | PASS | None | Already in place before this audit | A file added after the choice still follows the account at release time |
| No immediate access | `PUT /verification/recipients`, document and asset GET | Parul cannot open either before release | List and direct GET stay closed. Saving does not write a grant. | Recipient tests 1 and the account test | PASS | None | None | None found in these tests |
| Old file grant | `canReadDocument`, dashboard `canSeeDocument`, Ask `visibleSnapshot`, `snapshotSubjects` | A document-level grant must not open an attached file | Before the fix, a document grant was enough even when the account had no grant | `ignores an old grant stored on a file that belongs to an account` | FIXED AND RETESTED | Attached files honored their own Legacy grant and their own recipient rows | Read paths ignore a Legacy grant on an attached file. Release uses only the account's recipients. Old rows are kept. | Leave-impact can still count a Legacy file as visible if an old document grant exists. No such live grant was found. |
| After account release | Same read paths | Parul can open the account and the statement | After an account grant, both GET requests succeed. Before it, both are 404, including download. | Same retest | PASS | None | Covered by the read-path fix | Downloaded copies cannot be recalled |
| Unselected member | Existing release test | Another member sees neither | Stranger document and download stay 404 after a full release | `releases only designated items...` | PASS | None | None | None found |

Direct API calls were used for GET document, GET download, GET asset, and Ask. Hiding the statement in the catalog is not the access check.

## Historical recipient assignments

Read-only query of the development database `familyos` on 18 December 2026:

| Check | Count |
| --- | --- |
| Documents attached to an account | 23 |
| Recipient rows stored on those documents | 0 |
| Recipient rows stored on accounts | 2 |
| Active release grants on those documents | 0 |
| Document recipients who are not on the parent account | 0 |

No conflicting historical assignment was found. Nothing was deleted, merged, or rewritten. The code now refuses to honor a document-level Legacy grant or document-level recipient list for an attached file, if one appears later.

## Secure instructions

| Feature | Expected | Test | Result |
| --- | --- | --- | --- |
| Private until release | Parul receives 404 before the clock finishes | `releases a secure note only to the named recipient` | PASS |
| Only the named person after release | Parul can read the phrase. Another member receives 404. | Same test, and the full release test | PASS |
| Not household-visible | `isReleased` is not used as household access | Code in `instructions.service.ts` and `canReadNote` | PASS |
| Ask | An unassigned member does not receive the phrase or the note id | Same tests | PASS |
| Trusted helper who is not a recipient | Cannot read the document after approving | Full release test: the other helper is not a recipient and cannot read | PASS |

## Recipient management

| Feature | Test | Result |
| --- | --- | --- |
| One recipient, duplicates collapse, no grant | `saves one recipient without granting access` | PASS |
| Two recipients, remove one, the other remains | `saves two recipients and removes only the one that was cleared` | PASS |
| Cancel without saving | `does not save recipients when the owner never confirms` | PASS |
| Password required | Route schema and `assertPassword` | PASS in the save calls used by the tests |
| Change during an open check-in | The open case keeps the earlier person. The later person gets nothing. | `keeps the earlier recipient list...` PASS |
| Child and no-account profiles | Shown ineligible. `isVerified` is not the check. | Covered by the first recipient test for a child profile |
| Owner is not a recipient | `recipientBlock` | PASS by code and catalog filter |
| No automatic selection of spouse, owner, or Full Access | Catalog returns people unchecked except saved rows | PASS by implementation review |

Adding someone after a completed release does not write a grant. That path is the same `replaceRecipients` function, which never creates grants. A new release is required. This was reviewed in code and covered indirectly by the "change during verification" test. A dedicated "add after RELEASED" test was not added.

## Verified release workflow

Configuration under test: 10 days, 72 hour grace, 2 helper approvals, 48 hour final window. The server clock is passed in. The phone clock is not used.

| Step | Test | Result |
| --- | --- | --- |
| Missed check-in releases nothing | `starts verification after a missed check-in and releases nothing` | PASS |
| Owner check-in during grace cancels | `cancels verification when the owner checks in during the grace period` | PASS |
| One of two approvals does not release | `does not release when only one of two helpers approves` | PASS |
| Full wait, only named recipients, private account stays private | `releases only designated items to selected recipients after every wait` | PASS |
| Second worker pass does not duplicate grants | `releases once when the worker runs twice` | PASS |
| Cancel invalidates approvals | `invalidates approvals when the owner cancels` | PASS |
| Expired approval rejected | `rejects an approval after the request expires` | PASS |
| Check-in racing release leaves no grant on a cancelled case | `does not leave grants behind when a check-in races the release` | PASS |
| Later evaluation does not reopen grace | `keeps a grace-period case in place across a later evaluation` | PASS |
| Helper dispute holds the case | `respondToRequest` sets `ON_HOLD` and does not release | NOT VERIFIED. No integration test sends `DISPUTE`. |

Duplicate approvals are blocked by the unique helper request per case. That constraint was not given its own test.

## Private records

The full release test keeps a private bank account invisible to the recipient. Saving recipients does not change everyday visibility. A household or shared record can be prepared, and the people who can already see it keep that access. A private record stays hidden from a named recipient until a verified grant exists. Owner, spouse, Full Access, and trusted helper do not receive a private Legacy item unless they are named and a grant exists.

## Search, Ask AI, and emergency brief

Ask and the emergency brief both use `visibleSnapshot`. Attached files are included only when the parent account is visible. A Legacy grant on the file alone is ignored. Confidential notes are included only for the author or a note grant.

| Check | Result |
| --- | --- |
| Unassigned member Ask for a secure-note phrase | PASS in the release and recipient tests |
| Parul Ask before an account grant, searching the statement name | PASS in the old-grant test. No citation for that file |
| Emergency brief uses the same filtered snapshot | PASS by code review. No separate emergency authorization was added. A device run of the brief was not done. |
| Download of an unauthorized file | PASS. Status 404 |

## Notifications

In-app `notification` rows are created inside the same transaction as the release event, with a unique dedupe key. The messages in `COPY` do not include document titles or note text. The release test counts one recipient notice when the worker runs twice.

Real delivery to a phone, email, or SMS was not exercised. There is no push provider in this path. Result: **NOT VERIFIED** for delivery. In-app records: PASS in the duplicate-worker test.

## Background monitor

`startLegacyReleaseMonitor` runs once a minute from `server.ts` and returns immediately unless `LEGACY_RELEASE_AUTOMATION` is `true`. Each pass takes advisory lock `481516234`. Release updates only a case still in `FINAL_NOTICE`. A thrown pass is logged and retried on the next minute.

The API was restarted during this audit with the variable unset. A production restart with a pending case and the flag still off was not left running for a day. Result for "no premature release while disabled": PASS by code and by the tests calling `evaluateLegacyReleases` only when they pass `{ enabled: true }`. Result for an unattended production soak: **NOT VERIFIED**.

## Database integrity

Unique recipient key: `(subjectType, subjectId, memberId)`. Unique grant key: `(caseId, subjectType, subjectId, recipientUserId)`. One open case per rule is enforced by the partial index created in tests and in the applied migration. Grants require a case, a member, and a user. File `storageUrl` is not rewritten when recipients change.

Live development data showed no orphaned active document grant on an attached file and no duplicate-style conflict. Test data is synthetic.

## Regression results

| Group | Executed | Passed | Failed | Skipped | Not run |
| --- | --- | --- | --- | --- | --- |
| Legacy release (`legacy-release.integration.test.ts`) | 10 | 10 | 0 | 0 | 0 |
| Legacy recipients (`legacy-recipients.integration.test.ts`) | 7 | 7 | 0 | 0 | 0 |
| Vault access (`vault-access.integration.test.ts`) | 3 | 3 | 0 | 0 | 0 |
| Document archive (`documents-archive.integration.test.ts`) | 2 | 2 | 0 | 0 | 0 |
| Asset and document archive (`asset-document-archive.integration.test.ts`) | 1 | 1 | 0 | 0 | 0 |
| Household, leave, rejoin, restoration (`household.integration.test.ts`) | 35 | 35 | 0 | 0 | 0 |

The five backend integration files above were run together: 23 passed. The household file was run separately: 35 passed. No test in those files was skipped. No other suite exists in `backend/src` for this area.

The account-label assertion was run once more after the wording change: 1 passed.

## Files changed in this audit

- `backend/src/modules/legacy/legacy-release.service.ts` — attached files release only from the account's recipients. Catalog note says "Includes its attached file".
- `backend/src/modules/documents/documents.service.ts` — an attached file does not open from its own Legacy grant.
- `backend/src/modules/dashboard/dashboard.service.ts` — same rule for vault counts and lists.
- `backend/src/modules/ai/ai.service.ts` — same rule for Ask and the emergency brief.
- `backend/src/legacy-recipients.integration.test.ts` — account-and-file list, and old document grant.
- `docs/legacy-release-blueprint.md` — one sentence on old file grants.
- `docs/legacy-end-to-end-security-audit.md` — this report.

## Confirmed defects

1. An attached statement could be opened with a Legacy grant or recipient list of its own, even when the account had not been released to that person. Fixed and retested.

## Fixed defects

1. The defect above. Retest: document GET, download, asset GET, and Ask stay closed with only a document grant. They open after an account grant. The old recipient row is still in the table.

## Remaining risks

- Automatic release is off. Turning it on is a separate decision after this audit, not part of it.
- Notification delivery beyond the in-app table was not verified.
- A helper dispute is implemented as `ON_HOLD` and was not driven by an integration test.
- A file already downloaded cannot be recalled. Removing a recipient blocks later API access only.
- Leave-impact still treats a Legacy document grant as visibility. That does not open the file through the vault, Ask, or download. No live grant of that kind exists.
- The installed preview app does not include this client or server behavior until it is reloaded against this API or rebuilt.

## Missing coverage

- `DISPUTE` from a signed-in helper through the HTTP route.
- A recipient added only after a case is already `RELEASED`, as its own test.
- Device delivery of notifications.
- A soak of the monitor with the flag off across an API restart while a real case is pending. The code path no-ops when the flag is unset.

## Production blockers

- Do not set `LEGACY_RELEASE_AUTOMATION=true`.
- Do not describe the Legacy module as production-ready while notification delivery and the dispute path are unverified on a device.
- The security rules that were tested on synthetic data passed. That is not the same as a production verification.

## Recommendation

Keep automatic release disabled. The account-and-file rule and the old-grant bypass are fixed on this API. Use the test results above as the record of what was actually executed. Do not treat in-app notification rows as proof that a phone received a message.

Later the same day, owner-contact confirmation and disputes during the final window were added. Those rules are in `docs/legacy-release-blueprint.md` and `docs/legacy-notification-dispute-audit.md`. This earlier audit does not retest them.
