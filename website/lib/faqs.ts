export type FaqCategory =
  | "General"
  | "Family"
  | "Vault"
  | "Legacy"
  | "Security"
  | "Emergency"
  | "AI"
  | "Pricing";

export type Faq = {
  category: FaqCategory;
  question: string;
  answer: string;
};

export const faqCategories: FaqCategory[] = [
  "General",
  "Family",
  "Vault",
  "Legacy",
  "Security",
  "Emergency",
  "AI",
  "Pricing",
];

export const faqs: Faq[] = [
  {
    category: "General",
    question: "What is FamilyOS?",
    answer:
      "FamilyOS is a family continuity platform. A household keeps people, assets, documents, emergency contacts, beneficiaries, executors, and legacy instructions together so the right person can find them when life changes.",
  },
  {
    category: "General",
    question: "Who is FamilyOS for?",
    answer:
      "It is for households who want one calm place for practical family information: parents, partners, adult children helping a parent, and anyone who has been asked “where is that document?” more than once.",
  },
  {
    category: "General",
    question: "Does FamilyOS replace a lawyer, insurer, or financial adviser?",
    answer:
      "No. FamilyOS organizes the information those professionals and your family need. It does not provide legal, tax, insurance, or investment advice, and it does not file claims or execute a will.",
  },
  {
    category: "General",
    question: "Is there a mobile app?",
    answer:
      "FamilyOS is built as a mobile app for iOS and Android. Public store listings open with launch. Until then, households can join the waitlist and approved testers can install a preview build.",
  },
  {
    category: "General",
    question: "What does the home screen show?",
    answer:
      "Home brings the household into one view: readiness, attention items, recent documents, and a path into Family, Vault, Legacy, Emergency, and Ask.",
  },
  {
    category: "Family",
    question: "How do I create a family?",
    answer:
      "After you create an account, you create a household and add the people who belong in it. Each person can have a name, relationship, contact details, and roles such as guardian, executor, or emergency contact.",
  },
  {
    category: "Family",
    question: "Can I invite someone else?",
    answer:
      "Yes. Invitations let another person join the household. You can revoke an invitation that has not been accepted. Access follows membership, not a shared password.",
  },
  {
    category: "Family",
    question: "What roles can a person have?",
    answer:
      "A family member can be marked as a guardian, an executor, or an emergency contact. Those flags describe responsibility inside the household. They do not by themselves create a legal appointment.",
  },
  {
    category: "Family",
    question: "Can a person opt out of the emergency list?",
    answer:
      "Yes. Emergency opt-out stays in place so someone is not pulled back onto the emergency roster after records are cleaned up.",
  },
  {
    category: "Vault",
    question: "What can I store in the vault?",
    answer:
      "Financial assets and documents. Categories include banking, insurance, property, vehicles, identity, legal, medical, education, keys and valuables, and other records you choose to keep.",
  },
  {
    category: "Vault",
    question: "Can I record nominees and beneficiaries?",
    answer:
      "Yes. Assets can carry the people connected to them, so a household can see who is named without hunting through paper files.",
  },
  {
    category: "Vault",
    question: "Can I archive a document and bring it back?",
    answer:
      "Documents and assets can be archived and later restored. Archived family members and emergency contacts can also be restored. Legacy guides and sealed directives are archived permanently.",
  },
  {
    category: "Vault",
    question: "Who can see vault records?",
    answer:
      "Records belong to the household and are available to signed-in members according to their access. FamilyOS does not publish your vault. Empty fields stay empty and show as not saved yet.",
  },
  {
    category: "Legacy",
    question: "What is a legacy guide?",
    answer:
      "A guide is a written instruction for the people you choose: how a bill is paid, where a record lives, how a decision should be approached. It is your voice, kept with the household.",
  },
  {
    category: "Legacy",
    question: "Can an archived guide be restored?",
    answer:
      "No. Archiving a guide or a sealed directive is permanent. Family members, emergency contacts, documents, and assets still have restore.",
  },
  {
    category: "Legacy",
    question: "What are release rules?",
    answer:
      "Release rules describe when a legacy instruction should become available, including check-ins and approvals you set. FamilyOS does not invent a waiting period, an approval count, or an owner release if you have not saved one.",
  },
  {
    category: "Legacy",
    question: "What is a confidential directive?",
    answer:
      "A confidential directive is a sealed instruction for the household. It stays private until the release conditions you saved are met. If a name has not been saved, the screen says so instead of filling one in.",
  },
  {
    category: "Security",
    question: "How do I sign in?",
    answer:
      "You sign in with the email or mobile number on your account and your password. Sessions use signed access and refresh tokens. Signing out ends the session on that device.",
  },
  {
    category: "Security",
    question: "How are passwords stored?",
    answer:
      "Passwords are hashed before they are stored. FamilyOS does not keep your password in a form that can be read back.",
  },
  {
    category: "Security",
    question: "Can I delete my account?",
    answer:
      "Yes. Open the account menu, choose Delete Account, type DELETE, and confirm. The account is closed, sign-in is removed, and device sessions are signed out. Deletion cannot be undone from the app.",
  },
  {
    category: "Security",
    question: "Who owns the information I enter?",
    answer:
      "You do. FamilyOS stores it so you and the people you authorize can use the product. You can export what you need before you delete an account, and you can remove your account at any time.",
  },
  {
    category: "Emergency",
    question: "What is emergency mode?",
    answer:
      "Emergency mode gathers the household’s critical information into one screen: contacts, medical notes you saved, the ambulance number you saved, and a short brief. It is built for a stressful minute, not for browsing.",
  },
  {
    category: "Emergency",
    question: "What is an emergency brief?",
    answer:
      "The brief is a concise read of the records you have already saved: people, phones, and instructions. It does not add facts that are not in the household.",
  },
  {
    category: "Emergency",
    question: "How do calls work?",
    answer:
      "Call Ambulance uses the ambulance number saved on the household. Call Emergency Number uses the primary emergency contact you listed. FamilyOS does not dial a placeholder number.",
  },
  {
    category: "Emergency",
    question: "Can I store medical information?",
    answer:
      "Yes. You can save medical notes, an ambulance number, and an address. Those fields hide after the first save so the emergency screen stays quiet until you choose to edit them.",
  },
  {
    category: "AI",
    question: "What can Ask do?",
    answer:
      "Ask searches the household you have already saved and answers in plain language, with a way to view the underlying records. A question such as which emergency contacts have a phone returns only named contacts that have a phone.",
  },
  {
    category: "AI",
    question: "Does Ask invent family facts?",
    answer:
      "No. Ask uses the household snapshot: people, assets, documents, instructions, and contacts you saved. If something was not entered, it is not treated as known.",
  },
  {
    category: "AI",
    question: "Is Ask a substitute for emergency services?",
    answer:
      "No. In an urgent situation, contact local emergency services. Ask can help you find a number or a note you stored. It cannot dispatch help.",
  },
  {
    category: "AI",
    question: "Where does a readiness answer come from?",
    answer:
      "When you ask about readiness, FamilyOS uses the live home and vault picture, not an older stored score that may have drifted from what you see on screen.",
  },
  {
    category: "Pricing",
    question: "Is there a free plan?",
    answer:
      "Yes. Free covers one household, a small family list, emergency contacts, core vault categories, and a readiness overview.",
  },
  {
    category: "Pricing",
    question: "Which plan is right for most households?",
    answer:
      "Family is the plan most households choose. It adds shared access, invitations, executors, confidential directives, and release rules.",
  },
  {
    category: "Pricing",
    question: "Can I change plans later?",
    answer:
      "Yes. You can start free and move to Essential, Family, or Lifetime. Records stay with the household.",
  },
  {
    category: "Pricing",
    question: "What does Lifetime include?",
    answer:
      "Lifetime is a single payment for Family-plan access for the life of the current FamilyOS product, including updates to that product. It is not a promise of a different future product.",
  },
];
