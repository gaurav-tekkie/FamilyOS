export const site = {
  name: "FamilyOS",
  tagline: "Protect What Matters. Prepare For What Doesn't.",
  description:
    "FamilyOS is a family continuity platform that helps households organize their assets, documents, family information, emergency contacts, beneficiaries, executors, legacy instructions, and succession plans so loved ones never have to search for critical information during difficult situations.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://familyos.app",
  supportEmail: "support@familyos.app",
  socials: [
    { label: "X", href: "https://x.com/familyos" },
    { label: "LinkedIn", href: "https://www.linkedin.com/company/familyos" },
    { label: "Instagram", href: "https://www.instagram.com/familyos" },
  ],
} as const;

export const productLinks = [
  { href: "/family", title: "Family", text: "Members, invitations, roles, and a shared household." },
  { href: "/vault", title: "Vault", text: "Assets, documents, nominees, and the categories that matter." },
  { href: "/legacy", title: "Legacy", text: "Guides, confidential directives, and release rules." },
  { href: "/emergency", title: "Emergency", text: "Contacts, a brief, medical details, and calm guidance." },
  { href: "/features", title: "All features", text: "Readiness, Ask, shared access, and the full platform." },
  { href: "/pricing", title: "Pricing", text: "Free, Essential, Family, and Lifetime." },
] as const;

export const companyLinks = [
  { href: "/about", title: "About", text: "Why FamilyOS exists and where it is going." },
  { href: "/security", title: "Security", text: "Access, privacy, ownership, and deletion." },
  { href: "/blog", title: "Blog", text: "Practical guides for households." },
  { href: "/contact", title: "Contact", text: "Support, waitlist, and product questions." },
  { href: "/faq", title: "FAQ", text: "Answers across family, vault, legacy, and pricing." },
] as const;

export const footer = {
  Product: [
    { href: "/features", label: "Features" },
    { href: "/family", label: "Family" },
    { href: "/vault", label: "Vault" },
    { href: "/legacy", label: "Legacy" },
    { href: "/emergency", label: "Emergency" },
  ],
  Company: [
    { href: "/about", label: "About" },
    { href: "/contact", label: "Contact" },
    { href: "/blog", label: "Blog" },
  ],
  Legal: [
    { href: "/privacy", label: "Privacy Policy" },
    { href: "/terms", label: "Terms of Service" },
    { href: "/security", label: "Security" },
    { href: "/delete-account", label: "Delete Account" },
  ],
} as const;

export const routes = [
  "/",
  "/features",
  "/family",
  "/vault",
  "/legacy",
  "/emergency",
  "/pricing",
  "/about",
  "/security",
  "/faq",
  "/contact",
  "/privacy",
  "/terms",
  "/delete-account",
  "/blog",
] as const;
