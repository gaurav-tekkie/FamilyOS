# Legacy release notes, current

These notes sit beside `docs/legacy-release-blueprint.md`. They do not weaken that blueprint.

## Personal plans

Each adult author has a separate plan, helper list, recipient list, and check-in rule. One adult cannot view or change another adult's plan.

When an author leaves or is removed, their household plan is disabled. Open verification is cancelled, grants from that plan are revoked, and pending helper requests are invalidated. Case and dispute history stay in place. The author receives a paused personal plan that keeps their own selected records and confidential notes. Old helpers, recipients, grants, and verification cases are not copied. The new plan stays unconfirmed until the author reviews it. Saving, confirming, creating, or updating a rule does not start release checks. A new rule starts paused. Activation is a separate password-confirmed step. Rejoining does not reactivate the old rule or recreate grants. Automatic release stays off.

## Missed-check-in release

A missed check-in starts verification. Grants are written only after grace, confirmed owner contact, helper approvals, the final window, and a second eligibility check. A dispute sets `ON_HOLD`. Automatic release stays off unless `LEGACY_RELEASE_AUTOMATION=true`. Leave that variable unset.

## Manual confidential-note sharing

The note author can share one confidential note immediately after entering their password, naming a recipient, and turning on `ownerReleaseEnabled`. That path is an owner-authorized share. It is not a missed-check-in release and does not use helper approvals.

## Recipients after release

Changing recipients after `RELEASED` does not reuse the earlier approval. A newly added person receives no grant until a later verified release. Removing a person revokes that person's grant.

## Historical visibility

`canViewDocument()` does not treat `visibility = LEGACY` as a grant. A leftover historical row stays visible to the owner, and to a named recipient only after a verified grant.
