# Family member permissions

This is the source of truth for household membership. A household is a collaboration space. Household ownership controls administration. Personal ownership controls documents, legacy information, and privacy. Joining a household does not transfer ownership of a person's own content.

Who can see, edit, share, or delete a document is defined in `docs/vault-permissions.md`. This document does not change those rules.

Role checks for invites, removal, ownership transfer, leaving, and the family tree belong in one helper module. Pages and endpoints call the helpers below and do not decide membership permissions on their own.

## Roles

Exactly one Owner exists at a time.

| Role | Who this is | Stored as |
| --- | --- | --- |
| Owner | The household creator, or the person who later received ownership | `FamilyMembership.role` is `OWNER` |
| Full Access | A trusted manager, such as a spouse, adult child, or caregiver | Member `accessLevel` is `4`. An existing `ADMIN` membership is also Full Access |
| Standard Member | A regular participant | Any other active member |
| Viewer | A read-only participant | `FamilyMembership.role` is `VIEWER` |

### Owner

Can invite members, remove members, transfer ownership, edit household settings, edit emergency contacts, delete the household, and manage the subscription.

### Full Access

Can invite members, manage household information, edit emergency contacts, create household records, manage readiness items, create Vault records, and maintain household documents that were shared with them.

Cannot delete the household, transfer ownership, or remove the Owner.

### Standard Member

Can maintain their own profile, upload documents they own, share those documents, view household documents, and use household features. Seeing a household document does not let them edit it or replace its file.

Cannot manage the household, edit emergency contacts, remove members, or transfer ownership.

### Viewer

Can read household records that visibility already allows, including household documents and the family tree.

Cannot create, edit, upload, replace, share, archive, or delete Vault records. A Viewer is not Full Access, even if `accessLevel` is 4.

Only the Owner can invite someone as `ADMIN` or change a membership to `ADMIN`. Full Access can still invite a Standard Member or a Viewer.

`canManageVault()` remains the check for organizing the household Vault. It does not decide document visibility. Document visibility stays in `docs/vault-permissions.md`.

## Helpers

```ts
canManageHouseholdProfile()
canInviteMembers()
canRemoveMembers()
canTransferOwnership()
canLeaveHousehold()
canManageFamilyTree()
```

`canManageHouseholdProfile()` is true for the Owner and for Full Access. A Standard Member cannot change these.

## Household profile assets

These belong to the household. They do not belong to the creator, the uploader, or whoever currently holds the file.

`canManageHouseholdProfile()` is the only check for changing them:

- Family photo
- Family name
- Family instructions
- Emergency contacts
- Household settings
- Readiness information

`createdByUserId` may be stored as a record of who wrote something. It is not used to allow or deny a change. When a member leaves, these assets stay with the household. Personal documents and personal legacy notes still leave with their owner.

`canInviteMembers()` is true for the Owner and for Full Access.

`canRemoveMembers()` is true for the Owner against any member except the Owner, and for Full Access against a Standard Member. Nobody can remove the Owner.

`canTransferOwnership()` is true only for the Owner.

`canLeaveHousehold()` is true for a Standard Member and for Full Access. It is false for the Owner until ownership has been transferred. The Owner sees: "You must transfer ownership before leaving this family."

It is also false for the only guardian of a dependent, including a Standard Member or Full Access member who would otherwise be allowed to leave. They must assign another guardian, transfer the dependent, or remove the dependent profile first.

`canManageFamilyTree()` is true for the Owner and for Full Access when adding or correcting relationship links. Every member can view the family tree and update their own personal information.

## Joining

The Owner or a Full Access member sends the invite by phone number, email, or invite code.

When a person joins:

- A member profile is created and linked to their account.
- They are linked to that one household.
- Their personal Vault and legacy area belong to them.
- Their role is assigned from the invite. A new participant is a Standard Member unless the invite grants Full Access.

A person belongs to one active household at a time. Accepting an invite leaves or discards an empty household they alone owned.

## Personal ownership

Each member owns their profile, their documents, their legacy information, and their private notes. `createdByUserId` on a document stays with the creator, as described in `docs/vault-permissions.md`.

Emergency contacts are a household list. Every member can view them. Only the Owner or a Full Access member can add, edit, archive, restore, or delete them. That check is `canInviteMembers()`.

Parul can join Gaurav's household and still add documents, write legacy content, share a document, keep a document private, and leave later. Her content remains hers.

## Leaving

A member may leave at any time, except the Owner.

Before leaving, the household shows:

> You are leaving this household.
>
> Your personal documents will remain yours.
>
> Shared access granted through this household will be removed.
>
> Household-owned records will remain with the household.

Leaving does these things:

- Personal records must remain accessible to their creator before leaving, after leaving, and after rejoining a household.
- Personal documents, accounts, policies, and legacy notes stay with the member. `createdByUserId` does not change.
- Those records become private. Household sharing is removed.
- While the member's active household is the one they own alone, the records live there.
- When they rejoin a shared household, only records that started in that household come back. They stay private, keep the same creator, the same file, and the same link to a record that comes back with them. Records created after leaving stay in the household the member owns alone. Those records stay visible to the person who created them and are not copied into the household they rejoin. Other members do not see either set unless the owner shares a record that has returned to that household.
- The account is preserved.
- Membership in the previous household is removed.
- The previous household continues.
- Family relationships, the family tree position, and the previous role are kept for 30 days. `restoreUntil` is `leftAt` plus 30 days. The same verified phone number can restore that membership in the same household. Restoring does not bring back document shares, legacy permissions, executor assignment, or emergency access. After 30 days, an invite starts a new membership.

The Owner cannot leave while they still own the household. They transfer ownership first, then leave as Full Access.

A sole guardian cannot leave until another guardian exists. This includes a Standard Member and a Full Access member. The household asks them to assign another guardian, transfer the dependent, or remove the dependent profile first.

Deleting the household is separate. Only the Owner can delete it. Each member then keeps their own account and their own records.

## Ownership transfer

The Owner transfers ownership to one person who is all of the following:

- an active member of this household
- a Full Access member
- an adult with their own account

After the transfer:

- The chosen member becomes the Owner (`FamilyMembership.role` is `OWNER`).
- The previous Owner becomes Full Access. Their profile `accessLevel` is `4` and their membership role is `ADMIN`. The transfer does not set that role to `MEMBER`.
- The household, its members, and its records stay in place.
- Private documents stay with their creators. The new Owner does not gain access to them.

A later, explicit change can set that person to a Standard Member. The transfer itself does not.

## Removing a member

Removal now uses the same personal-record handoff as leave for records the removed person created. The removed person keeps a personal household. Records created by other people stay with the household. The author's household Legacy plan is disabled, and a paused personal plan is created without old helpers, recipients, grants, or verification state.

The Owner may remove a member. Full Access may remove a Standard Member. Nobody may remove the Owner.

When a member is removed:

- Their account remains.
- Personal records stay owned by them.
- The household loses access to their private records and their legacy records.
- Household sharing on records they had shared is removed.

## One household

Parul belongs to one household. To have a household of her own she either leaves and becomes the Owner of a new household, or she receives ownership of the current household and stays. She cannot belong to two active households.

## A member who has died

There is no deceased-member workflow in the current application. The proposed rules are in `docs/deceased-member-proposal.md`. No one is marked deceased automatically, and a death report does not release confidential information.

## Checks

1. Parul joins. She has a profile, a personal Vault, and can upload a private document.
2. A private document Parul creates is visible only to Parul.
3. Parul leaves. Her documents stay with her, the household loses access, and her account remains.
4. The Owner cannot leave until ownership is transferred.
5. Gaurav transfers ownership to Parul. Parul becomes Owner. Gaurav becomes Full Access. The household stays intact.
6. Removing a Standard Member removes the membership, keeps ownership of their personal data, and removes household sharing.
