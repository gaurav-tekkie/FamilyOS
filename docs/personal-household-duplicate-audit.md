# Personal household duplicate audit

Audit date: 17 December 2026.

Database: `familyos` (read-only). No households, memberships, records, files, or schema were changed.

This audit uses the current application rules in `backend/src/modules/families/family.repository.ts`, `family-lifecycle.service.ts`, `assets.service.ts`, `documents.service.ts`, and `instructions.service.ts`.

## Executive summary

| Item | Result |
| --- | --- |
| Households reviewed | 16 |
| Active users | 6 |
| Memberships | 18 |
| Households with one owner membership and no other linked account | 14 |
| Users with more than one such household | 2 |
| Confirmed redundant personal households | 3, all owned by Parul |
| Suspected duplicates | 0 |
| Live personal records split across households | No. Parul's two live bank accounts are in one household. |
| Records inaccessible because of the household split | No. Soft-deleted records are hidden because they are deleted. |
| Privacy violations found | No. Parul's accounts are private and have no share rows. |
| Households or records cleaned up | None |

The old leave flow created a new personal household on every leave and wrote the audit message `You have successfully created your own family.` on that household. A household is a confirmed leave-created household when `families.created_at` is within one second of that audit event. A later leave that reuses a household writes the same message, but the household's creation time stays in the past. That distinction was used here.

A household was not called a duplicate only because it has one member.

## How a personal household is chosen today

`findPrimaryMembership` prefers a household that still has another person: another membership, or a non-deleted profile whose user is null or is someone else. If every household is hers alone, it uses the membership with the latest `joined_at`.

`soloHome`, used the next time she leaves, reuses the owner-only household she joined most recently. It does not create another household when that one exists. It does not look at which household holds the records.

`discardSoloOwnedFamilies` runs on rejoin. It deletes an owner-only household only when that household has no documents, financial assets, family instructions, confidential notes, or emergency contacts. Soft-deleted rows still count, so a household that only contains deleted vault records is kept.

Creator access does not require the record's household to be the active one. List, open, edit, and download include records whose `created_by_user_id` is the signed-in user. Another member does not receive those records unless the record is in their household and is shared or household-visible.

## Confirmed duplicates

### Parul

User `5257e9af-4ad7-46bf-859e-d6f96ca07a83`. No active user named Gaurav exists. The owner of Gg's family is user `97384807-12f5-40ec-b355-c01d4bd66bba`, display name Gg.

Parul has four owner memberships and no membership in Gg's family. Each household is named `Parul's family`, has one membership, one active self profile, no other linked account, and no guardian. Each was created by a leave: creation time and the leave audit are the same second. There is no earlier registration household for this user in this database. The four households are the duplicate set. Three are redundant.

| Household | Created (UTC) | Role | Classification | Why |
| --- | --- | --- | --- | --- |
| `e2a87191-5b3c-41e6-854a-b9a0ad9f052e` | 2026-12-16 17:36:18 | Owner, active | Confirmed redundant | Leave audit 17:36:19. Holds only soft-deleted vault rows. |
| `4d27bf38-2c46-425b-a121-ef37141950ac` | 2026-12-16 17:40:36 | Owner, active | Confirmed redundant | Leave audit 17:40:36. Holds one soft-deleted bank account. |
| `5003dee8-caa5-4ce9-b4c3-c41a7a1c17cd` | 2026-12-16 18:31:31 | Owner, active | Confirmed redundant | Leave audit 18:31:31. No vault records. |
| `4adc9eb6-06fc-4be8-883a-fc810a3fd04c` | 2026-12-16 18:35:17 | Owner, active | Keep | Leave audit 18:35:17. Holds both live bank accounts. Also the household the current code would select and reuse. |

Recommended canonical personal household: `4adc9eb6-06fc-4be8-883a-fc810a3fd04c`.

That choice is not "newest wins" by itself. It is the only one of the four that contains her live records, and it is also the newest. Those two facts agree for Parul. They would not have agreed if a later leave had created an empty household after the records had already landed.

### What each of Parul's households contains

`e2a87191-5b3c-41e6-854a-b9a0ad9f052e`

- Bank account `ae5eb570-dfb4-4337-ad6c-25652e3d9ebf`, name Kotak, private, soft-deleted, origin null, no shares, no linked documents.
- Bank account `c4b5dec1-e845-497f-b966-6e589d4db752`, name Test sbi, private, soft-deleted, origin null, no shares.
- Document `6af75c99-0469-48aa-99e4-c50a76dae086`, file name Test sbi, private, soft-deleted, local file reference present, linked to the Test sbi account in the same household.
- 1 notification, 1 leave audit.
- No family instructions, confidential notes, emergency contacts, invitations, restoration rows, readiness rows, or legacy release rule.

`4d27bf38-2c46-425b-a121-ef37141950ac`

- Bank account `51ce5dc0-31b8-4894-aaa0-aed02f91ebb5`, name Kotak, private, soft-deleted, origin null, no shares, no documents.
- 1 notification, 1 leave audit.
- No other household records.

`5003dee8-caa5-4ce9-b4c3-c41a7a1c17cd`

- 1 notification, 1 leave audit.
- No financial records, documents, notes, contacts, invitations, or restoration rows.

`4adc9eb6-06fc-4be8-883a-fc810a3fd04c` (keep)

- Bank account `8296d72e-c90f-432e-bf44-653469e09e66`, name Kotak personal, type bank account, private, not deleted.
- Bank account `26717e15-ce56-4675-8f0f-976c0a2fa6a8`, name Kotak shared, type bank account, private, not deleted.
- Both created by Parul. Both have `origin_family_id` `20469b6d-6026-44dd-8e79-7a108433a6d0` (Gg's family). Owner profile is in this same household and is not deleted. Share count is 0. Linked live document count is 0.
- 1 notification, 1 leave audit.
- No confidential notes.

No live document is attached to either live account. The only Parul document found is the soft-deleted Test sbi file above.

The two live Kotak rows and the two soft-deleted Kotak rows use different ids. The deleted rows have no origin household. They were not treated as the same account.

## Special investigation: Parul's accounts

| Record | Where it is | Owner | Visibility | Origin | Parul can open it | Gg can open it | File | Shares |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Kotak personal `8296d72e-c90f-432e-bf44-653469e09e66` | `4adc9eb6-06fc-4be8-883a-fc810a3fd04c` | Parul | Private | Gg's family | Yes. She created it, and this is her active household. | No. He did not create it, it is not in his household, and it has no share. | No linked document | None |
| Kotak shared `26717e15-ce56-4675-8f0f-976c0a2fa6a8` | same household | Parul | Private | Gg's family | Yes | No | No linked document | None |
| Kotak `ae5eb570-dfb4-4337-ad6c-25652e3d9ebf` | `e2a87191-5b3c-41e6-854a-b9a0ad9f052e` | Parul | Private | null | Hidden because `is_deleted` is true | No | None | None |
| Kotak `51ce5dc0-31b8-4894-aaa0-aed02f91ebb5` | `4d27bf38-2c46-425b-a121-ef37141950ac` | Parul | Private | null | Hidden because deleted | No | None | None |
| Test sbi `c4b5dec1-e845-497f-b966-6e589d4db752` | `e2a87191-5b3c-41e6-854a-b9a0ad9f052e` | Parul | Private | null | Hidden because deleted | No | Deleted local file `6af75c99-0469-48aa-99e4-c50a76dae086`, still linked | None |

Gg's own private files named Kotak and Test sbi live in his personal household `d6916f1a-42a0-4afb-9da5-0ea4699de45b`. They are not linked to Parul's accounts. They must not be merged with hers.

## Household that looks single-member and is not a duplicate

Gg (`97384807-12f5-40ec-b355-c01d4bd66bba`) owns two households that each have one membership.

| Household | Created | What it is |
| --- | --- | --- |
| `20469b6d-6026-44dd-8e79-7a108433a6d0`, Gg's family | 2026-12-13 17:39:33. Membership rejoined 2026-12-16 16:45:18 | The shared household. One active spouse profile linked to Gg, one active child profile with no login, deleted profiles including a guardian, 4 restoration snapshots, 1 invitation, 1 family instruction, 1 emergency contact, 1 legacy release rule, 1 live household-visible term insurance, 1 live private Sbi account, both created by Gg, origin null. Not a personal-household duplicate. |
| `d6916f1a-42a0-4afb-9da5-0ea4699de45b`, Gg's family | 2026-12-16 16:41:58, leave audit 114 ms later | His one personal household, created when he left. Keep it. It holds live private records: Sbi bank, Term insurance, a confidential note titled iPhone pwd, and four local documents (Kotak, Test sbi, Sbi bank, Term insurance). Two documents are linked to the two assets. No shares. |

He does not have a second personal household. The current selector treats Gg's family as the active household because the child profile is another person. His personal records stay visible through creator access. The next leave reuses `d6916f1a-42a0-4afb-9da5-0ea4699de45b`.

Gg has two live insurance rows both named Term insurance, in the two households above. They are separate ids. This audit does not call them duplicates.

## Other households

Eight other users have exactly one owner-only household. They were not classified as duplicates. A second user named Parul (`196b32cb-217a-49d9-97e6-e1a7543b70cc`) owns one household, `0b013d90-ef14-4e7e-841a-da534c85cc9a`. That user is not the Parul above.

No household has two owners.

## Integrity findings

| Finding | Severity | Detail |
| --- | --- | --- |
| Three redundant Parul households | Medium for the two that hold soft-deleted rows. Low for the empty one. | Live records are not split. Deleting a household cascades and would hard-delete the soft-deleted Kotak and Test sbi rows. |
| Soft-deleted Test sbi is not in the vault | Low for this audit | The row and its file reference still exist. Hiding is the delete flag, not membership. |
| No live file on Parul's two current accounts | Low | `document_count` is 0. Nothing to relink. |
| Two live assets whose creator user is deleted | High, separate from household duplication | Savings Vault `d237256d-39dc-4051-b373-3e9f8f2859ef` (household `08764989-280b-4a48-834e-9dc0f2033b2d`, household visibility) created by deleted user Owner `b3901fdd-c451-4eb6-bc5e-044e5c53f062`. Sbi home loan `bd656143-0e48-4d88-be5c-d957ae9dcb3a` created by deleted user GG `d53c5486-63e3-48b1-bcce-639127093952`. Those creators cannot sign in. Do not fold this into a household merge. |
| Broken account-document links | None found | No live document points at a missing asset, an asset in another household, a missing file reference, or an owner profile in another household. |
| Shares to someone outside the record's household | None | |
| Origin pointers at Parul's four personal households | None | Her live accounts point at Gg's family. Removing a personal household would not null an origin on a live record. Removing Gg's family would. |
| Same display names | Not duplicates | Kotak, Test sbi, Sbi, and Term insurance appear on more than one id. Creators and households differ. |

There is no tasks table. Reminders are rows in `notifications`.

## Risk assessment

- Critical: none. Parul's live accounts are private, unshared, and readable by her. Gg cannot read them.
- High: cascading delete of a household that still has soft-deleted vault rows. Also the two live records owned by deleted users, which are outside this consolidation.
- Medium: Parul's two older households that still hold deleted accounts and one deleted file. They are real history, not empty shells.
- Low: `5003dee8-caa5-4ce9-b4c3-c41a7a1c17cd`, which has only the leave audit and the leave notification.

## Proposed consolidation plan

Do not run this plan until it is reviewed. This audit did not move or delete anything.

### A. Households to retain

- Parul: `4adc9eb6-06fc-4be8-883a-fc810a3fd04c`. It already holds both live accounts, their origin, and her owner profile.
- Gg: keep both `20469b6d-6026-44dd-8e79-7a108433a6d0` (shared household) and `d6916f1a-42a0-4afb-9da5-0ea4699de45b` (his only personal household).
- Every single-member household that belongs to a different user.

### B. Retirement candidates

Only after a second read-only check on the day of the change:

- `5003dee8-caa5-4ce9-b4c3-c41a7a1c17cd` is the only candidate that has no vault, contact, instruction, invitation, or restoration dependency. Rejoin already deletes this shape of household through `discardSoloOwnedFamilies`. An explicit retirement should do no more than that path.
- `e2a87191-5b3c-41e6-854a-b9a0ad9f052e` and `4d27bf38-2c46-425b-a121-ef37141950ac` are not retirement candidates while their soft-deleted accounts and file row are still required. They are redundant as active homes, not empty.

### C. Records

Leave the two live accounts where they are. Do not change `created_by_user_id`, `visibility`, `origin_family_id`, owner profile, or file references. There is no live file to move. Do not restore shares. Do not copy Gg's similarly named files onto Parul's accounts.

Soft-deleted Kotak and Test sbi rows should stay in place until there is an explicit decision to preserve or discard deleted history. Moving them is optional and is not required for Parul to see her current accounts. If they are ever moved, move the deleted document with the deleted Test sbi account so `asset_id` still matches, and do not clear `is_deleted`.

### D. Memberships

Keep Parul's owner membership on the canonical household. Do not recreate a membership in Gg's family. Restoration snapshots, invitations, the child profile, and the guardian history belong to Gg's family and stay there. The redundant households have no invitations and no restoration rows. Their only membership is Parul's owner row, which would go away only if that household itself is retired.

### E. Obsolete households

- Retain the canonical personal household and the shared household.
- Retain the two households that still hold soft-deleted records until deleted history is decided.
- The empty household may be removed by the existing rejoin cleanup, or retired in a later change after the checklist below.
- Do not archive by flipping a flag. The schema has no household archive state, and this audit does not add one.

A future selector, if one is built, should pick the owner-only household that holds the user's live creator records, and use latest `joined_at` only as a tie-break. Do not implement that in place of the current rule without a separate change. For Parul today, both rules select the same household.

## Regression coverage

`backend/src/household.integration.test.ts` already covers:

1. A member leaves a shared household.
2. A personal household is created on the first leave.
3. The member rejoins.
4. The member leaves again (`keeps private and shared accounts visible immediately after leaving` leaves, rejoins, then leaves).
5. Not covered as an assertion. That test checks the second home is not the shared household. It does not check that the second home id equals the first personal household, or that the number of owned households stays the same.
6. Not covered. Nothing counts households before and after the second leave.
7. Personal accounts stay visible immediately after leave, including a private account and a previously shared account.
8. The linked document still opens and its download location is unchanged.
9. Both accounts are private after leave.
10. Rejoin does not restore the old share. The owner cannot see the accounts.
11. The document stays linked to the account.
12. The owner cannot read the other member's private account. Full Access and rejoin after 30 days have the same visibility checks.

Missing tests, not added in this audit:

- Second leave reuses the existing personal household id and does not insert another `families` row.
- An older empty personal household is not chosen ahead of the household that holds the live accounts, if both exist.
- Soft-deleted accounts in an older personal household are not hard-deleted by leave, rejoin, or the empty-household cleanup.
- A file that belongs to the owner is not attached to a member record with the same display name.

## Validation checklist for a future cleanup

Before:

- Read the four Parul households again. Confirm the two live account ids are still only in `4adc9eb6-06fc-4be8-883a-fc810a3fd04c`.
- Confirm share counts are still 0 and visibility is still private.
- Confirm `origin_family_id` is still Gg's family.
- Confirm no new document, note, contact, invitation, or restoration row appeared on a household proposed for retirement.
- Confirm no `origin_family_id` points at a household proposed for retirement.
- Export the soft-deleted account ids and the Test sbi document id if those households might be removed later.

After any retirement of the empty household only:

- Parul still has one owner membership on `4adc9eb6-06fc-4be8-883a-fc810a3fd04c`.
- Both live account ids still exist once, with the same creator, visibility, origin, and owner profile.
- Gg still cannot see them.
- Gg's family, his personal household, and his files are unchanged.
- The two soft-deleted households still exist unless a separate approved step moved or retained their deleted rows first.

## Outstanding questions

- Whether the soft-deleted Kotak rows and Test sbi were earlier versions of the two live accounts, or separate accounts Parul deleted. The ids, null origins, and delete flags do not prove they are the same accounts. They should not be merged on the name alone.
- Whether the soft-deleted Test sbi file should remain downloadable to Parul from a trash view. The current vault hides deleted rows. The file reference is still stored.
- What should happen to live records whose creator user is already deleted. That is a different cleanup from personal-household consolidation.

## Safety

This document is the only change made for the audit. The queries were `SELECT` only, against `familyos`. No household was deleted, merged, or archived. No record was moved. Creators, visibility, origin households, shares, memberships, and the API were left as they were.
