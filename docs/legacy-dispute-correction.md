# Legacy dispute correction

This note records the accidental-dispute flow added after `docs/legacy-release-blueprint.md`. Earlier audit files are unchanged.

## What stays the same

A valid dispute still sets the verification case `ON_HOLD` immediately. The original request stays `DISPUTED`. The held case does not release. The owner can cancel it by checking in with a password. A later release needs a new missed check-in and fresh checks.

## What was added

The helper confirms before the dispute is submitted. After the dispute, that same helper can report that the concern was accidental. The report is a separate correction row. It does not change the dispute, the hold, or any grant.

## Correction-request lifecycle

1. The helper confirms and submits a dispute. The request becomes `DISPUTED` and the case becomes `ON_HOLD`.
2. That helper may report a mistake. The correction starts as `MISTAKE_REPORTED`.
3. `UNDER_REVIEW`, `MISTAKE_ACKNOWLEDGED`, `CONCERN_UNRESOLVED`, and `REVIEW_CLOSED` are reserved. The API does not apply them.

The original dispute row is not overwritten. A repeated report by the same helper returns the existing correction.

## Review

No reviewer is authorized. Owner and helper review attempts are rejected. The proposed reviewer role is documented in the release blueprint and is not enabled.

Each rejected review writes `DISPUTE_REVIEW_REJECTED`. A successful mistake report writes `DISPUTE_MISTAKE_REPORTED`. Those events record the actor, case, and that verification remains paused. They do not store passwords, tokens, or confidential Legacy content.

## ON_HOLD protection

Reporting a mistake does not change `ON_HOLD` to `ACTIVE`, restart verification, mark the dispute `APPROVED`, restore expired requests, create grants, or release confidential information.

## Fresh verification

Reporting a mistake does not open a new case. A new case can start only after the owner cancels the held case and a later missed check-in opens verification again. Old approvals and old contact confirmations stay on the old case. Unresolved disputes remain blocking. Automatic Legacy release stays disabled.

## Unresolved product decisions

- Who, if anyone, may review an accidental-dispute report.
- Whether a later authorized review may acknowledge a mistake.
- Whether a new verification case may be opened by any process other than owner cancellation followed by a later missed check-in.
