# Permission field classification

This note exists so a later change does not treat a stored field as a permission rule. The rules stay in `docs/vault-permissions.md` and `docs/family-members-permissions.md`. The helpers in `backend/src/modules/vault/permissions.ts` and `backend/src/modules/families/member-permissions.ts` are what enforce them.

## Permission Source of Truth Rule

Only the following fields may be used directly in permission helpers:

- visibility
- role
- access_level

All other fields are metadata, compatibility fields, or future-design fields.

A permission helper must not evaluate `can_edit`, `access_scope`, `confidentiality_level`, `is_shared_with_family`, or `family_accessible` unless the corresponding blueprint is updated first.

## Source of Truth

These fields are the permission decision.

**visibility**

On `documents` and `financial_assets`. Values are `PRIVATE`, `SHARED`, `HOUSEHOLD`, and `LEGACY`.

`canViewDocument()` and `canEditDocument()` read this column. `PRIVATE` is the owner only. `SHARED` is the owner and the people named on a share row. `HOUSEHOLD` is every active member, for both viewing and updating. `LEGACY` is the owner until a verified release grant exists for a named recipient, and that recipient can view only. See `docs/legacy-release-blueprint.md`.

**access_level**

On `family_members`. `4` is Full Access.

Full Access can invite, manage household information, edit emergency contacts, and organize the Vault. It does not open someone else's private record.

**role**

On `family_memberships`. `OWNER` is the household Owner. `ADMIN` is also Full Access. There is exactly one Owner.

`OWNER` can transfer ownership and delete the household. A membership role does not decide which documents a person can see.

The helpers also identify who the record belongs to and who was named on a share. Those facts are not extra permission columns, and they do not override visibility, role, or access_level:

- `created_by_user_id` is the document owner. It does not change when someone else uploads a file or edits details. Older rows with no creator fall back to `uploaded_by`.
- A row in `document_shares` or `asset_shares` means that person was explicitly shared the record. The row is the share. The `can_edit` column on that row is not.
- A Legacy document is visible to a named recipient only after a verified release grant. `family_members.is_executor` selects trusted helpers. It does not grant viewing. See `docs/legacy-release-blueprint.md`.
- `family_members.is_guardian` and `date_of_birth` decide whether the only guardian of a dependent may leave.
- `family_instructions.created_by` records who wrote a household instruction. `canManageHouseholdProfile()` does not read it.

## Compatibility Fields

These fields stay in sync with Source of Truth so the current app keeps working. They are not a second permission system.

**is_shared_with_family**

On `documents`. The app switch "Visible to the whole household" still sends this boolean. The API turns it into `visibility`: true means `HOUSEHOLD`, false means `PRIVATE`. Responses set the boolean from `visibility`, not the other way around.

**family_accessible**

On `financial_assets`. Same switch, same mapping, for an account or policy.

When both a boolean and `visibility` are present, `visibility` wins. Do not add a check that allows access because one of these booleans is true while `visibility` says something else. Write the boolean from `visibility` so they do not drift.

## Future Permission Fields

These columns are saved and returned. The permission helpers do not read them. Do not wire them into `canViewDocument()`, `canEditDocument()`, or the membership helpers unless the blueprints are changed first.

**can_edit**

On `document_shares` and `asset_shares`.

It is left from a design where a named share could be view-only. Today, being named on the share is enough to view and update the record. The flag is stored, sent back on the share list, and copied into an editor set that no permission check uses.

Do not make `can_edit = false` hide a record or block an upload. That would split the blueprint in two and block a spouse from filing a shared policy.

**access_scope**

On `confidential_instructions`.

It is stored with the legacy note. Reading a note is still the creator until that note is released. `access_scope` does not grant access.

**confidentiality_level**

On `confidential_instructions`.

It is stored and returned with the note. It does not change who can read, edit, or delete it.

## Not Used

(none)

Every column above is either a permission decision, a compatibility mirror, or stored for a later design. None of them should be dropped as unused, and none of the future fields should be promoted into a permission check by accident.
