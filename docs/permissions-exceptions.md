# Permissions exception register

These three behaviors are part of the blueprints. Family instructions are in `docs/vault-permissions.md`. Emergency contacts and the sole-guardian leave rule are in `docs/family-members-permissions.md`.

## Exception 1: Family instructions

Family instructions are visible to every active member of the household.

They do not use `PRIVATE`, `SHARED`, `HOUSEHOLD`, or `LEGACY`. `canViewDocument()` does not filter the family-instruction list.

Creating, editing, and deleting a family instruction uses `canManageHouseholdProfile()`. The Owner and Full Access can change it. A Standard Member can read it and cannot change it. `createdByUserId` is not the authorization check.

## Exception 2: Emergency contacts

Emergency contacts are household records.

Only the Owner or a Full Access member can add, edit, archive, restore, or delete them. That check is `canManageHouseholdProfile()`.

Every household member can view the emergency contact list.

## Exception 3: Sole guardian

A member who is the only guardian of a dependent cannot leave.

This applies to a Standard Member and to Full Access, even though `canLeaveHousehold()` would otherwise allow them to leave. The household asks them to assign another guardian, transfer the dependent, or remove the dependent profile first.

The Owner is still blocked by the ownership rule and must transfer ownership before leaving.
