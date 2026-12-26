# Legacy user experience, current

This successor replaces the setup assumptions in `docs/legacy-user-experience-blueprint.md`. The original file is kept for reference. Release rules stay in `docs/legacy-release-blueprint.md`.

Legacy is a personal preparation flow. It does not share records by itself.

## Eligible items

An adult author can prepare records they created, including records that are already `PRIVATE`, `SHARED`, or `HOUSEHOLD`. Saving recipients does not change everyday visibility. An attached file stays on its account.

A leftover `LEGACY` visibility label is historical. New writes cannot set it.

## Helpers and recipients

Zero, one, or more eligible helpers may be saved. Two distinct eligible helpers are required before verified automatic release can operate.

A recipient must be an active household member with their own login, other than the plan author. A child, a profile with no login, or a deleted member cannot be saved.

## Dashboard wording

If automated release is inactive, the dashboard says the plan is saved and that automated release is not active. It does not say the plan is ready for release.

Ready for verification means two eligible helpers and two required approvals are in place. It does not mean automatic release is on. `LEGACY_RELEASE_AUTOMATION` stays unset.

## Dispute confirmation

The helper buttons are Approve and Dispute. Dispute does not submit immediately. The screen asks "Raise a concern?" with "This will pause the Legacy verification process. No information will be released while the concern is being reviewed." Go Back closes that question and submits nothing. Raise Concern requires the password and then pauses the verification. The success notice is "Concern recorded" and "The Legacy process has been paused."

After that, only the helper who disputed sees "I raised this concern by mistake". The screen asks "Report a mistake?" Go Back submits nothing. Report Mistake saves the report and shows "Mistake reported" and "Your report has been saved. The Legacy process remains paused." Reporting the mistake keeps the process paused. It does not approve the request or release anything.
