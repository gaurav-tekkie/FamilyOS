export type ArticleSection = {
  heading?: string;
  paragraphs: string[];
};

export type Article = {
  slug: string;
  title: string;
  description: string;
  date: string;
  readingMinutes: number;
  category: string;
  sections: ArticleSection[];
};

export const articles: Article[] = [
  {
    slug: "how-to-build-a-family-emergency-plan",
    title: "How To Build A Family Emergency Plan",
    description:
      "A calm, practical emergency plan: who to call, which details to keep together, and how to make them findable in under a minute.",
    date: "2026-11-12",
    readingMinutes: 7,
    category: "Emergency",
    sections: [
      {
        paragraphs: [
          "An emergency plan is a short list the household can use when nobody has time to search. It is not a binder of every possible disaster. It is the names, numbers, and notes that turn a confusing hour into a sequence.",
          "Start with people, not scenarios. Write down who should be called first, who can reach the children or an older parent, and who has a key. If a person should not be listed, leave them off. A shorter true list is more useful than a long one nobody trusts.",
        ],
      },
      {
        heading: "Put the calls in one place",
        paragraphs: [
          "Save the ambulance or local medical number your household actually uses. Save the primary emergency contact with a real phone number. A plan that depends on someone remembering a number from a refrigerator magnet will fail the day the kitchen is not an option.",
          "Add one line for each person: name, relationship, and the reason you would call them. “Priya, sister, can reach the school” is enough. You can refine it later.",
        ],
      },
      {
        heading: "Add only the medical facts you would want said aloud",
        paragraphs: [
          "Allergies, a regular medicine, a clinic name, and an address are enough for most households. You do not need a full chart. Write what a family member would want to hand to a clinician or read from a phone.",
          "Review the note once after you save it. If a field is blank, leave it blank. Guessing a dose or a diagnosis is worse than a gap.",
        ],
      },
      {
        heading: "Tell one other person where it lives",
        paragraphs: [
          "A plan only works if a second person can open it. Invite the person who would actually be holding the phone. Show them the emergency screen once, on an ordinary day, and agree that this is the list you will keep current.",
          "Then put a reminder on the calendar twice a year. Update numbers when someone changes phones. Remove people who are no longer the right call. The plan stays short because you edit it.",
        ],
      },
      {
        heading: "Practice the first minute",
        paragraphs: [
          "Open the emergency view and read the primary contact out loud. Confirm the ambulance number is the one you intend. Confirm Ask, if you use it, points at that same contact and does not invent another.",
          "That is the whole drill. If it takes more than a minute, the plan is still too scattered, and the next edit is to remove something, not to add a new section.",
        ],
      },
    ],
  },
  {
    slug: "what-every-family-should-store-digitally",
    title: "What Every Family Should Store Digitally",
    description:
      "The records worth keeping in a family vault: identity, money, property, care, and the notes that explain them.",
    date: "2026-11-18",
    readingMinutes: 8,
    category: "Vault",
    sections: [
      {
        paragraphs: [
          "Most families already have the important papers. They are in email, a drawer, a photo roll, and a portal that needs a password nobody wrote down. A digital vault is useful when it collects the few records someone else would need, with a name on each one.",
          "Store a copy, and store the explanation. A policy PDF without the insurer’s name and the person who is named on it is only half a record.",
        ],
      },
      {
        heading: "Identity and household basics",
        paragraphs: [
          "Keep identity documents you are comfortable storing: the ones you are tired of photographing again at every counter. Add the family list itself, with relationships and current phone numbers. This is the map for everything else.",
        ],
      },
      {
        heading: "Money, cover, and property",
        paragraphs: [
          "Banking, insurance, loans, and property are the categories that create the most searching. For each one, record the institution, the asset name, and any nominee or beneficiary you already know. Upload the statement or policy if you have it. If you do not, save the account name anyway so the gap is visible.",
          "Education records, medical documents, and legal papers belong in their own categories so a school form does not sit on top of a property deed.",
        ],
      },
      {
        heading: "The note beside the file",
        paragraphs: [
          "Write one or two sentences: what this is, who to contact, and what not to cancel. Those sentences are what a spouse or an adult child can act on. The PDF is the proof.",
          "Archive what is no longer current instead of deleting it in a hurry. Documents and assets can come back if you archived too quickly. Review the vault a few times a year and let readiness show you the empty spots.",
        ],
      },
    ],
  },
  {
    slug: "choosing-executors-and-beneficiaries",
    title: "Choosing Executors And Beneficiaries",
    description:
      "How to choose the people named on a household’s records, and how to tell them without turning it into a legal lecture.",
    date: "2026-11-24",
    readingMinutes: 7,
    category: "Legacy",
    sections: [
      {
        paragraphs: [
          "An executor is the person you would trust to follow instructions. A beneficiary or nominee is a person named on a particular asset or wish. They are different jobs. Families run into trouble when one word is used for both, or when the name on a form does not match the person everyone assumes.",
          "FamilyOS can record the people and the roles you intend. It does not create the legal appointment. If a will, a policy, or a bank form needs a signature, that still happens with the institution or the professional who handles it.",
        ],
      },
      {
        heading: "Choose for the work, not the honor",
        paragraphs: [
          "The right executor is organized, available, and willing. The right beneficiary is the person you mean to name on that asset. Those can be the same person. Often they are not. Write the role next to the name so the household can see the difference.",
          "Talk to the executor before you rely on them. A short conversation now saves a surprised relative later. Tell them where the household’s records live and which professional, if any, already has the formal documents.",
        ],
      },
      {
        heading: "Make the list match the paperwork",
        paragraphs: [
          "If a policy already names someone, record that name as it appears. If you want a different person, the change has to happen on the policy, not only in a note. Use the vault to see the mismatch. Use the guide to explain what you want done about it.",
          "Leave a field blank when you have not decided. A blank that says it has not been saved is clearer than a guessed name.",
        ],
      },
    ],
  },
  {
    slug: "preparing-for-unexpected-events",
    title: "Preparing For Unexpected Events",
    description:
      "A continuity checklist for ordinary households: access, instructions, and a rhythm that survives a busy year.",
    date: "2026-11-28",
    readingMinutes: 6,
    category: "Continuity",
    sections: [
      {
        paragraphs: [
          "Preparation is a set of small decisions made on a normal week. Travel, a hospital stay, a new job in another city, or a parent who needs help all ask the same question: can someone else find the practical details?",
          "You do not need a complete archive before you begin. You need a household, a few current contacts, and the records that would be painful to reconstruct.",
        ],
      },
      {
        heading: "Five steps that cover most households",
        paragraphs: [
          "Create the family and mark who can be called. Add the assets and documents you already have on hand. Name beneficiaries and an executor where you have actually chosen them. Write the instructions you would otherwise leave in a chat thread. Look at readiness and fill the next gap, not every gap.",
          "Check in on a schedule you will keep. A legacy release can depend on a check-in you configured. If you have not set a rule, do not assume one exists.",
        ],
      },
      {
        heading: "Keep access human",
        paragraphs: [
          "Share membership with the person who should have it. Do not share a password. If someone should no longer have access, remove the membership. If you want your own account gone, delete it from the account menu after you have exported anything the household still needs.",
          "The aim is continuity with a light touch: enough structure that a hard week does not start with a search.",
        ],
      },
    ],
  },
];

export function getArticle(slug: string): Article | undefined {
  return articles.find((article) => article.slug === slug);
}
