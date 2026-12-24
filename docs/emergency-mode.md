# Emergency Mode

Emergency Mode is the in-app brief at `/emergency`. It does not place calls by itself. Quick actions use the device phone or maps after the person chooses them.

## Data sources

| Source | Who can see it |
| --- | --- |
| Emergency contacts | Every active household member. Only the Owner or Full Access can change the list. |
| Family members, parents, guardians, children | Household directory. Phone numbers come from the member profile or a matching contact. |
| Family emergency instructions | Every active household member. |
| Medical profiles and `EMERGENCY_INFO` records | Vault visibility rules. A private medical profile stays with its owner. |
| Insurance accounts and unattached insurance documents | Vault visibility rules. Policy number, insurer, helpline, and expiry appear only when the actor can already see the record. |
| Household emergency facts stored on the actor's own emergency profile | The signed-in person. |

Ask AI and the emergency brief both filter vault rows through `canViewDocument()` before assembly.

## Privacy

Emergency Mode does not reveal another member's private vault records. Household contacts and family instructions are intentionally shared. Confidential Legacy notes are not used as emergency sources.

`emergencyOptOut` is returned on a person. The current brief still lists parents, guardians, and children and leaves hiding to the screen.

## Emergency number

The brief can show a saved ambulance number or a hospital contact. The app must not trigger a real emergency call during testing.
