# Vault permissions

This is the source of truth for Vault authorization. The implementation lives in `backend/src/modules/vault/permissions.ts`. Every Vault list, detail, download, search, Ask AI, emergency brief, upload, edit, share, and delete path calls these helpers. An endpoint must not decide permissions on its own.

## Three separate decisions

Family membership answers what a person can do for the household. It does not decide which documents they can see.

Document ownership answers who controls access. Every record stores `createdByUserId`. That person is the owner. Ownership does not change when someone else uploads a file, replaces a file, edits metadata, adds notes, or updates reminders. `uploadedById` records who placed the file. It is not the owner. Older rows that have no `createdByUserId` fall back to `uploadedById`.

Visibility answers who can see the record. Editing answers who can help maintain it. Seeing a shared record does not grant editing.

## Membership

A family member is Owner, Full Access, or Standard Member.

`canCreateOwnDocument()` is true for every active household member. It allows creating a personal Vault record, uploading the first file, and creating a legacy instruction. New records are private and `createdByUserId` is the member who created them.

`canManageHouseholdVault()` is true for the household Owner, an Admin, and a member whose access level is Full Access. A Viewer is never Full Access. It allows organizing the household Vault and maintaining a `HOUSEHOLD` record. It does not grant visibility of a private record, sharing, or deletion of someone else's record, and it is not required to create a personal record.

Who may invite, remove, leave, or transfer household ownership is defined in `docs/family-members-permissions.md`.

## Visibility

New records are `PRIVATE`.

| Level | Who can see it |
| --- | --- |
| `PRIVATE` | The owner only |
| `SHARED` | The owner and the people named on the share |
| `HOUSEHOLD` | Every active member of the household |
| `LEGACY` | An older marker. New preparation leaves visibility as `PRIVATE`, `SHARED`, or `HOUSEHOLD`. A leftover `LEGACY` record is visible to the owner, and to a named recipient only after a verified release grant. |

The app switch "Visible to the whole household" sets `HOUSEHOLD`. The older flags `isSharedWithFamily` and `familyAccessible` are true only for `HOUSEHOLD`. A named share with nobody selected is rejected. A named share must be an active member of the same household.

A file attached to an account or policy uses that record's owner and visibility. Sharing the account shares its files. Making the account private makes its files private. Uploading a file does not change `createdByUserId`.

A record the actor cannot see returns 404. A record they can see but cannot change returns 403.

## Helpers

### `canViewDocument()`

True when the actor is the owner, the record is `HOUSEHOLD`, the record is `SHARED` and the actor is on the share list, or that person holds an active Legacy release grant for that record. A grant adds read-only access and does not change everyday visibility. Turning the Legacy plan on, missing a check-in, or being marked as a trusted helper does not grant access. The release rules are in `docs/legacy-release-blueprint.md`.

Used by the Vault list, Vault details, downloads, Ask AI, search, the emergency brief, and Family Ready. Family Ready counts a file only when this actor can see a stored file.

Family instructions are the exception. They are always visible to every active household member. They do not use `PRIVATE`, `SHARED`, `HOUSEHOLD`, or `LEGACY`, and `canViewDocument()` does not filter that list. Creating, editing, and deleting one uses `canManageHouseholdProfile()`, so the Owner and Full Access can change them. The person who wrote the instruction is recorded, and that column is not an authorization check.

### `canEditDocument()`

True only when the actor is the owner, the record is `SHARED` and the actor is a named editor, or the record is `HOUSEHOLD` and the actor can manage the household Vault.

A named share stores two lists. `sharedWithUserIds` is who can see the record. `sharedEditorIds` is who can maintain it. If `sharedEditorIds` is omitted, every named person is an editor, so the current share screen keeps working. If `sharedEditorIds` is sent as an empty list, the named people can view and cannot edit or replace the file. A named viewer cannot upload, replace a file, or update details.

A `HOUSEHOLD` record is visible to every active member. A Standard Member is a household viewer: they can open and download it, and they cannot edit it or replace its file. The Owner, an Admin, and Full Access are household editors and can maintain it. A Viewer role can read what visibility allows and cannot write any Vault record.

A legacy grant is view-only. A private record can be edited only by its owner.

Allows uploading files, replacing files, updating metadata, changing reminders, adding notes, updating expiry dates, and maintaining nominees on a record the actor can edit.

Does not allow deleting the record, changing visibility, or changing who it is shared with.

File replacement uses this write check. `canViewDocument()` alone is not enough to replace a file.

### `canManageDocumentAccess()`

True only for the owner.

Allows sharing, unsharing, making the record private, making it household, and any other visibility change. Also allows changing which member profile the record is assigned to.

### `canDeleteDocument()`

True only for the owner.

Allows delete, archive, restore, and purge.

## Examples

Parul creates Medical Report as `PRIVATE`. Parul sees it. Gaurav does not.

Personal records must remain accessible to their creator before leaving, after leaving, and after rejoining a household.

Parul leaves the household and later rejoins. A report she created in that household comes back still `PRIVATE`, with the same creator and the same file. She sees it in the household vault. A record she creates after leaving stays in the household she owns alone. She can still open it. It is not copied into the household she rejoins. Gaurav does not see either record until she shares one that has returned. Leaving does not change `createdByUserId`.

Parul shares Medical Report with Gaurav as a named editor. Both see it. Other members do not. Gaurav can update the details and replace the PDF. He cannot make it private, remove Parul, or delete it. Parul can set it back to `PRIVATE`, and Gaurav loses it again.

Parul shares Medical Report with Rohan as a named viewer. Rohan can open it. He cannot update the title or replace the file.

Gaurav creates Term Insurance and shares it with the whole household. Gaurav can edit it. Parul has Full Access, so she can edit it and upload the policy PDF. Rohan is a Standard Member, so he can see the policy and cannot replace the file. The owner stays Gaurav. Parul cannot make it private, remove Gaurav, or delete it.

Parul uploads a file onto Gaurav's household document. The upload succeeds because she is a household editor. Ownership stays Gaurav. Parul cannot change visibility.

## What stays with the person

When a member leaves, records assigned to their member profile move with them. Those records become private and `createdByUserId` stays with the person who created them, so they can still see them in their new household. Rejoining brings back only the records that started in that household. Records created after leaving stay in the member's own household and remain visible to their creator. Transferring household ownership does not reveal the previous owner's private records. The creator keeps access to their own private records after they are no longer household Owner.
