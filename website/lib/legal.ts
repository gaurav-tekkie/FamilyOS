export type LegalSection = {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
};

export const privacyUpdated = "December 1, 2026";

export const privacySections: LegalSection[] = [
  {
    id: "who",
    title: "Who we are",
    paragraphs: [
      "FamilyOS (“we”, “us”) provides a family continuity application and this website. This policy describes how we handle personal information when you use the FamilyOS app, join a household, or contact us from this site.",
      "FamilyOS is a productivity and records product. It is not a law firm, insurer, bank, or healthcare provider.",
    ],
  },
  {
    id: "collect",
    title: "Information we collect",
    paragraphs: ["We collect information you give us and a small amount of technical information needed to run the service."],
    bullets: [
      "Account details, such as your name, email address, mobile number, and a hashed password.",
      "Household information you choose to enter: family members, roles, emergency contacts, assets, document names and files, legacy instructions, and readiness activity.",
      "Messages you send to support or through the waitlist and contact forms.",
      "Session information, such as authentication tokens and basic device or log data needed to keep the service reliable and secure.",
    ],
  },
  {
    id: "use",
    title: "How we use information",
    paragraphs: ["We use personal information to provide FamilyOS and to communicate with you."],
    bullets: [
      "Create and secure your account, and keep you signed in on your devices.",
      "Show your household its own records, including search and emergency views that read what you saved.",
      "Send invitations and service messages you request.",
      "Respond to support, waitlist, and contact requests.",
      "Protect the service against abuse and understand reliability problems.",
    ],
  },
  {
    id: "bases",
    title: "Why we are allowed to use it",
    paragraphs: [
      "We process account and household information to provide the service you asked for, and where needed with your consent. We process limited technical data to keep accounts secure. We do not sell personal information.",
    ],
  },
  {
    id: "sharing",
    title: "Who we share it with",
    paragraphs: [
      "Household records are visible to members of that household according to the product’s access rules. We share information with service providers who host, deliver, or support FamilyOS only so they can perform that work. We may disclose information if the law requires it, or to protect the security of our users and the service.",
      "We do not share your vault with advertisers.",
    ],
  },
  {
    id: "storage",
    title: "Storage and security",
    paragraphs: [
      "Passwords are stored as hashes. Sessions use signed tokens. Documents you upload are stored for your household and served through the application. No method of transmission or storage is perfectly secure. We design access so a person without an authorized session does not receive another household’s records.",
      "Public compliance programs such as independent security certifications are future goals. We will describe them on the security page only after they are in place.",
    ],
  },
  {
    id: "retention",
    title: "How long we keep it",
    paragraphs: [
      "We keep account and household information while the account is active and as needed to provide the service. When you delete your account, we close it, remove the ability to sign in, and sign out device sessions. Some records may remain for a short period in backups or where we must keep them to meet a legal obligation, resolve a dispute, or protect the service. We do not use a deleted account to sign anyone in.",
    ],
  },
  {
    id: "rights",
    title: "Your choices",
    paragraphs: [
      "You can review and update household information in the app. You can export what you need before closing an account. You can delete your account at any time from the account menu, or read the steps on our delete-account page. You can ask us questions at support@familyos.app.",
    ],
  },
  {
    id: "children",
    title: "Children",
    paragraphs: [
      "FamilyOS accounts are for adults managing a household. A household may store information about children that a parent or guardian chooses to enter. Do not create an account if you are not old enough to consent to these terms where you live.",
    ],
  },
  {
    id: "international",
    title: "International transfers",
    paragraphs: [
      "If we use infrastructure outside your country, your information may be processed there. We take steps appropriate to an MVP service so providers only handle it to run FamilyOS.",
    ],
  },
  {
    id: "changes",
    title: "Changes to this policy",
    paragraphs: [
      "We will update this page when the policy changes and adjust the date above. If a change materially affects how we use account information, we will provide a clearer notice in the product or by email.",
    ],
  },
  {
    id: "contact",
    title: "Contact",
    paragraphs: ["Questions about privacy: support@familyos.app."],
  },
];

export const termsUpdated = "December 1, 2026";

export const termsSections: LegalSection[] = [
  {
    id: "agreement",
    title: "Agreement",
    paragraphs: [
      "These terms govern your use of the FamilyOS applications and this website. By creating an account or using the service, you agree to them. If you are using FamilyOS for a household, you confirm you have permission to store the information you enter about other people.",
    ],
  },
  {
    id: "service",
    title: "The service",
    paragraphs: [
      "FamilyOS helps a household organize people, assets, documents, emergency contacts, and legacy instructions. Features can change while the product is in active development. We may add, limit, or retire a feature, and we will try to avoid removing access to records you stored without notice.",
      "FamilyOS does not provide legal, tax, insurance, medical, or investment advice. Names, roles, and release rules you save are organizational records. They do not by themselves execute a will, change a beneficiary at a bank, or contact emergency services.",
    ],
  },
  {
    id: "accounts",
    title: "Accounts",
    paragraphs: [
      "You are responsible for the activity under your login and for keeping your password confidential. Do not share your password. Invite people through the product instead. You must provide accurate account contact details so we can reach you about the service.",
    ],
  },
  {
    id: "content",
    title: "Your content",
    paragraphs: [
      "You keep ownership of the information and files you submit. You give FamilyOS a limited permission to host, display, and process that content only so we can operate the service for your household. You are responsible for the accuracy of what you enter and for having the rights needed to upload a document.",
    ],
  },
  {
    id: "use",
    title: "Acceptable use",
    paragraphs: ["You agree not to misuse FamilyOS."],
    bullets: [
      "Do not attempt to access another household’s records.",
      "Do not upload unlawful content or content you have no right to store.",
      "Do not interfere with the service, probe it without permission, or use it to send spam.",
      "Do not rely on the app as the only copy of a record the law requires you to keep in a particular form.",
    ],
  },
  {
    id: "plans",
    title: "Plans and fees",
    paragraphs: [
      "Some features are offered on free and paid plans described on the pricing page. Paid billing begins when we say checkout is open. Prices can change for new purchases. Taxes may apply. Lifetime, when offered, covers the current FamilyOS product and its updates, not a separate future product.",
    ],
  },
  {
    id: "ip",
    title: "Our intellectual property",
    paragraphs: [
      "FamilyOS, the product design, and the website content we create are owned by FamilyOS or its licensors. These terms do not give you ownership of the product. You may not copy our branding or the site for your own product.",
    ],
  },
  {
    id: "end",
    title: "Closing an account",
    paragraphs: [
      "You may delete your account in the app by opening the account menu, choosing Delete Account, typing DELETE, and confirming. Deletion signs you out and removes sign-in. It is not reversible from the product. See the delete-account page for what to do first.",
      "We may suspend an account that violates these terms or puts other households at risk. Where reasonable, we will tell you why.",
    ],
  },
  {
    id: "warranty",
    title: "Disclaimers",
    paragraphs: [
      "The service is provided as available. We work to keep it reliable and accurate to the records you entered, and we do not warrant that it will be uninterrupted or that every record is complete. You are responsible for decisions you or your family make using the information.",
    ],
  },
  {
    id: "liability",
    title: "Limitation of liability",
    paragraphs: [
      "To the extent the law allows, FamilyOS is not liable for indirect or consequential losses, or for lost profits, arising from your use of the service. Our total liability for a claim relating to the service is limited to the amount you paid us for FamilyOS in the three months before the claim, or fifty US dollars if you paid nothing. These limits do not apply where the law does not allow them, including liability that cannot legally be excluded.",
    ],
  },
  {
    id: "law",
    title: "Law",
    paragraphs: [
      "These terms are governed by the laws of India, without regard to conflict-of-law rules. Courts in India may hear disputes, except where applicable law requires a different venue for a particular consumer claim.",
    ],
  },
  {
    id: "contact",
    title: "Contact",
    paragraphs: ["Questions about these terms: support@familyos.app."],
  },
];
