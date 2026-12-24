# Permissions test cases

These scenarios check the rules in `docs/vault-permissions.md` and `docs/family-members-permissions.md`. They do not add new rules.

People used below:

- Gaurav is the household Owner.
- Parul is his spouse and has Full Access.
- Rohan is their adult child and is a Standard Member.
- Meera is another Standard Member.

A new record starts private. The person who creates it remains its owner even if someone else later uploads a file or updates the details.

## 1. Husband and wife

**Scenario**

Gaurav and Parul share one household. Parul can help run the household and can keep her own records private.

**Initial setup**

Gaurav created the household. Parul has joined and has Full Access. Rohan is a Standard Member.

**User action**

Parul invites a relative, updates a household detail, adds an emergency contact, and creates a private medical report. She then tries to transfer ownership to herself and tries to delete the household.

**Expected result**

Parul can send the invite, update the household detail, and add the emergency contact. Her medical report is private and belongs to her. Gaurav and Rohan do not see it. Parul cannot transfer ownership and cannot delete the household. Gaurav still can.

## 2. Standard member

**Scenario**

Rohan stores his own papers without being given Full Access.

**Initial setup**

Rohan is a Standard Member with his own account. He has no Full Access.

**User action**

Rohan creates a passport record, uploads the passport PDF, updates the expiry date, and writes a personal legacy note. He tries to invite someone, remove Meera, transfer ownership, change household settings, and edit the emergency contact list.

**Expected result**

The passport record and the legacy note are created and belong to Rohan. The passport starts private. The upload succeeds and Rohan remains the owner. He can update his own profile. He cannot invite members, remove Meera, transfer ownership, change household settings, or edit emergency contacts. He can still view the emergency contact list and the family tree.

## 3. Ownership transfer

**Scenario**

Gaurav hands the household to Parul and stays in the household with Full Access.

**Initial setup**

Parul is an adult, has her own account, and already has Full Access. Gaurav owns a private tax document. A household insurance record belongs to Gaurav and is visible to the whole household. Rohan is a Standard Member.

**User action**

Gaurav transfers ownership to Parul. Parul and Rohan each try the same transfer. Gaurav then creates a new private record and tries to delete the household.

**Expected result**

The transfer succeeds only for Gaurav, and only because Parul is already a Full Access adult with an account. Parul becomes the Owner. Gaurav becomes Full Access. He does not become a Standard Member. The household, its members, and its records stay in place. Gaurav still sees his private tax document. Parul and Rohan do not. Gaurav can still create and upload his own records, invite members, and update household details. He cannot transfer ownership again and cannot delete the household. A transfer to Rohan is refused because Rohan is not Full Access.

## 4. Member leaving the household

**Scenario**

Rohan leaves. Gaurav cannot leave while he is still the Owner. A sole guardian cannot leave until another guardian exists.

**Initial setup**

Rohan owns a private education certificate and can also see a household insurance record created by Gaurav. Parul is the only guardian of a minor child. Gaurav is the Owner.

**User action**

Rohan confirms that he is leaving. Gaurav tries to leave without transferring ownership. Parul tries to leave while she is the only guardian.

**Expected result**

Before Rohan leaves, the household tells him that his personal documents stay his, shared access from this household is removed, and household-owned records stay with the household. Personal records must remain accessible to their creator before leaving, after leaving, and after rejoining a household. After he leaves, his account still exists. His education certificate stays with him, becomes private, and moves with him into the household he owns next. He can still open it. He no longer sees Gaurav's insurance record. If he rejoins, a certificate that started in that household comes back still private and still created by him. A record he creates after leaving stays in his own household, and he can still open it. It is not moved into the household he rejoins. Gaurav does not see either record unless Rohan shares a record that has returned. Gaurav's household continues and no longer shows Rohan as a member. Gaurav cannot leave. He is told to transfer ownership first. After he transfers ownership to Parul, he can leave as a Full Access member. Parul cannot leave while she is the only guardian. She is asked to assign another guardian, transfer the dependent, or remove the dependent profile first.

## 5. Private document

**Scenario**

Parul files a medical report that only she should see.

**Initial setup**

Parul, Gaurav, and Rohan are in the same household. No one has shared the medical report.

**User action**

Parul creates Medical Report and uploads the PDF. Gaurav and Rohan open the Vault, search, and ask the household assistant about it.

**Expected result**

Parul sees the report and can open the PDF. Gaurav and Rohan do not see it in the Vault, in search, in Ask AI, or in the emergency brief. The record belongs to Parul.

## 6. Shared document

**Scenario**

Parul lets Gaurav help with her medical report, then takes that access back.

**Initial setup**

Parul owns Medical Report. It is private. Rohan is also in the household.

**User action**

Parul shares the report with Gaurav only. Because no editor list is sent, Gaurav is a named editor. Gaurav updates the title and uploads a corrected PDF. Gaurav tries to make the report private, remove Parul, and delete it. Parul then makes the report private again. In a separate share, Parul names Rohan as a viewer only.

**Expected result**

Gaurav can see the report, update the title, and upload the PDF. Rohan cannot see it. The owner remains Parul. Gaurav cannot make it private, remove Parul, or delete it. After Parul makes it private, Gaurav no longer sees it. Parul still does. A named viewer can open the report and cannot update it or replace the file.

## 7. Household document

**Scenario**

Gaurav files a home insurance policy for the whole household. Parul helps maintain it. She cannot take control of it.

**Initial setup**

Gaurav creates Term Insurance and marks it visible to the whole household. Parul and Rohan are members.

**User action**

Parul opens the policy, updates a renewal date, and uploads the policy PDF. She tries to make it private, remove Gaurav, and delete it. Rohan opens the Vault and tries to replace the policy PDF. Gaurav adds a family instruction titled "Where the policies are kept."

**Expected result**

Parul and Rohan can both see the policy. Parul's upload and renewal update succeed because she has Full Access. Rohan can open the policy and cannot replace the file. The owner remains Gaurav. Parul cannot make the policy private, remove Gaurav, or delete it. The family instruction is visible to Gaurav, Parul, and Rohan. Gaurav and Parul can edit or delete it. Rohan cannot.

## 8. Legacy document

**Scenario**

Gaurav files a legacy letter. Executors can read it only after legacy release. They cannot change it.

**Initial setup**

Gaurav owns a legacy letter. Parul is marked as an executor. Rohan is not. Legacy release is not active. Gaurav has also written a personal legacy note.

**User action**

Parul and Rohan look for the letter. Gaurav then activates legacy release. Parul opens the letter and tries to edit it and delete it. Rohan looks again. Parul reads her own legacy note and Gaurav's legacy note.

**Expected result**

Before release, only Gaurav sees the letter, including after he saves Parul as the recipient. After the verified release in `docs/legacy-release-blueprint.md`, Parul can read it only if she was named as the recipient for that letter. Being an executor is not enough. She cannot edit it, upload a replacement, change who can see it, or delete it. Rohan still cannot see it. Gaurav remains the owner. Parul can create and read her own legacy note. She does not see Gaurav's private legacy note unless that note names her and the same verification finishes. Saving a recipient does not share the letter, and it does not turn the letter into a household document.

## 9. Ask AI

**Scenario**

The household assistant answers only from records that person is allowed to see.

**Initial setup**

Parul owns a private medical report. Gaurav owns a household home insurance policy. Rohan owns a private school certificate.

**User action**

Each person asks the assistant about the medical report, the home insurance policy, and the school certificate.

**Expected result**

Parul's answer can include her medical report and the home insurance policy. It does not include Rohan's certificate. Gaurav's answer can include the home insurance policy. It does not include Parul's report or Rohan's certificate. Rohan's answer can include his certificate and the home insurance policy. It does not include Parul's report. Asking does not change who owns a record.

## 10. Emergency brief

**Scenario**

The emergency brief shows the same records that person can already see in the Vault.

**Initial setup**

The household has Parul's private medical report, Gaurav's household home insurance policy, and Rohan's private school certificate. An emergency contact list exists.

**User action**

Parul, Gaurav, and Rohan each open the emergency brief. Rohan tries to change an emergency contact. Parul updates an emergency contact.

**Expected result**

Parul's brief includes her medical report and the home insurance policy, not Rohan's certificate. Gaurav's brief includes the home insurance policy, not the two private records. Rohan's brief includes his certificate and the home insurance policy, not Parul's report. All three can see the emergency contact list. Rohan cannot change it. Parul can, because she has Full Access.

## 11. Family invitation

**Scenario**

Gaurav or Parul invites Meera. She joins this household and keeps a personal vault. Rohan cannot invite anyone.

**Initial setup**

Gaurav is the Owner. Parul has Full Access. Rohan is a Standard Member. Meera has an account and is not in this household. If Meera already has an empty household of her own, she is its only member.

**User action**

Rohan tries to invite Meera. Parul invites Meera by phone, email, or invite code. Meera accepts as a Standard Member.

**Expected result**

Rohan's invite is refused. Parul's invite is sent. When Meera joins, she gets a member profile linked to this household, her own vault, and her own legacy area. She is a Standard Member. She belongs to this household only. An empty household she alone owned is no longer her active household. She can create a private document. Gaurav and Parul do not see that document.

## 12. Family removal

**Scenario**

Parul removes Rohan, a Standard Member. Nobody can remove Gaurav while he is the Owner.

**Initial setup**

Gaurav is the Owner. Parul has Full Access. Rohan is a Standard Member and owns a school certificate that was shared with the household. He also wrote a legacy note. Meera is another Standard Member.

**User action**

Meera tries to remove Rohan. Parul removes Rohan. Parul tries to remove Gaurav. Gaurav removes Meera.

**Expected result**

Meera cannot remove Rohan. Parul can remove Rohan because she has Full Access and Rohan is a Standard Member. Rohan's account remains. His school certificate and legacy note stay his. The household no longer sees them, and the household share on his certificate is removed. Parul cannot remove Gaurav. Gaurav can remove Meera. Meera's personal records stay hers, and the household loses access to them.

## 13. Legacy recipients

**Scenario**

Gaurav chooses who may receive a private document and a secure note after verification. Choosing them does not share anything now.

**Initial setup**

Gaurav owns Term Insurance and a secure note. Parul is a trusted helper with her own account. Rohan is another adult member. A child profile has no login. The document is private. Automated release is off.

**User action**

Gaurav selects Parul, saves, then selects Parul again. He adds Rohan, then removes Rohan. He opens the chooser and cancels. During an open check-in he replaces Parul with Rohan. After a completed release he adds a new person and removes Parul. Parul leaves and rejoins.

**Expected result**

One assignment exists for Parul. The document stays private until verification finishes, then only Parul can read it. Rohan's assignment is separate and removing it leaves Parul's. Cancel saves nothing. The open check-in still releases to Parul, not to the later list. A person added after release gets no access from the old approval. Removing Parul after release revokes her access. A file she already downloaded is not recalled. Rejoining does not restore it. The child is shown as unavailable. Rohan cannot open the document or the note, and Ask does not return the note text to him. A trusted helper who was not named cannot read the document.

## 14. Prepared-only Legacy plans

**Scenario**

A household has fewer than two trusted helpers. The owner can still save a Legacy plan. Verified release does not run.

**Initial setup**

Gaurav owns a private document and names Parul as the recipient. Parul has an account. There may be no trusted helper, only Parul, or Parul plus one other adult. Automated release is off.

**User action**

Gaurav saves the plan. He may also mark himself as a trusted helper, save an approval count of one, or remove a helper after verification has started. A profile with no login is marked as a helper.

**Expected result**

The plan stays saved. With no eligible helper the screen says Needs helpers. With one it says Prepared. With two it says Ready for verification and still does not say automatic release is active. Gaurav cannot be his own helper. Two profiles for Parul count once. A profile with no login does not count. One approval, or an approval count of one, grants nothing. If a helper becomes inactive or leaves during verification, the attempt is held and Parul still cannot open the document. Saving Parul as a recipient does not open the document.
