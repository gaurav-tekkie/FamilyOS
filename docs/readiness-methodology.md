# Family Readiness methodology

This is the current readiness specification. The original weighted framework is preserved in `Family OS Readiness Score v1.txt` and is superseded.

Scoring version: 3. Implementation: `backend/src/modules/readiness/scoring.ts`.

## Dimensions

| Key | Label | Assessed when |
| --- | --- | --- |
| `visibilityScore` | Information Access | Every filed record has a saved access choice. Sharing is optional. A leftover `LEGACY` label alone is not a reviewed choice. |
| `documentationScore` | Important Documents | Required supporting files are present for insurance, property, and document records. |
| `familyAccessScore` | Family Access | Household access is arranged, including a backup administrator. |
| `financialHygieneScore` | Financial Organization | Institution, nominee, notes, or files required by record type are present. Estimated value is optional. |
| `continuityScore` | Family Continuity | Each adult author's personal Legacy plan is confirmed, with helpers and recipients as required by that plan. |

Each dimension is `assessed`, `not_applicable`, `insufficient`, or `not_assessed`.

## Overall score

The stored household assessment averages the assessed dimension scores. If any dimension is `insufficient` or `not_assessed`, `overallScore` stays empty and `assessmentComplete` is false. `partialScore` may still be shown and must be labeled incomplete.

Historical rows keep the scoring version that produced them.

## Coverage and critical gaps

Coverage records whether insurance, property, loans, investments, emergency contacts, and continuity arrangements exist for the household.

Critical gaps are category-level recommendations. They do not include private record names, values, or identifiers.

## Household and actor-visible results

Household scoring uses every active household record. Only the Owner and Full Access members receive the household assessment, coverage, dimension scores, critical gaps, and findings.

A Standard Member receives a summary: overall or partial score, completion state, and generic notes. Category coverage, dimension scores, critical gaps that name record types, and findings are withheld.

Home and the Readiness screen must stay consistent with that rule. Family Ready vault counts remain actor-visible and still use `canViewDocument()`.

## Privacy and safety

Readiness never creates Legacy grants, never opens a verification case, and never changes sharing. Calculating readiness does not release confidential information.
