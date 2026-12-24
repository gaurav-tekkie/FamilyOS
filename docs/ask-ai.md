# Ask AI

Ask AI is a keyword and intent search over the signed-in person's visible household snapshot. It does not call an external AI model.

## Authorization

`AiService.ask` loads the family snapshot, then keeps only records `canViewDocument()` allows. Confidential notes are included only for the author or a named recipient after a verified grant.

A readiness question returns the same household score the dashboard already shows that person. It does not crawl private records.

## Citations

Citations name a visible document, account, member, contact, instruction, or readiness summary. The app opens the matching screen from that citation.

## Limitations

- Matching is keyword and intent based.
- Household directory facts such as member names and emergency contacts are visible to members by design.
- Ask AI cannot see another member's private vault record, even for the Owner or Full Access.
- Asking does not change ownership or sharing.
