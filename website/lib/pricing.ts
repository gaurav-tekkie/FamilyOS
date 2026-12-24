export type PlanId = "free" | "essential" | "family" | "lifetime";

export type Plan = {
  id: PlanId;
  name: string;
  price: string;
  cadence: string;
  summary: string;
  cta: string;
  popular?: boolean;
  features: string[];
};

export const plans: Plan[] = [
  {
    id: "free",
    name: "Free",
    price: "$0",
    cadence: "forever",
    summary: "Start a household and put the essentials in one place.",
    cta: "Join the waitlist",
    features: [
      "1 household",
      "Up to 5 family members",
      "Emergency contacts",
      "Core vault categories",
      "Readiness overview",
    ],
  },
  {
    id: "essential",
    name: "Essential",
    price: "$12",
    cadence: "per month",
    summary: "For one person organizing records the rest of the family may need.",
    cta: "Choose Essential",
    features: [
      "Everything in Free",
      "Up to 15 family members",
      "Unlimited documents and assets",
      "Nominees and beneficiaries",
      "Legacy guides",
      "Ask assistant",
    ],
  },
  {
    id: "family",
    name: "Family",
    price: "$24",
    cadence: "per month",
    summary: "The household plan: shared access, executors, and release rules.",
    cta: "Choose Family",
    popular: true,
    features: [
      "Everything in Essential",
      "Unlimited members",
      "Invitations and shared access",
      "Executors and emergency roles",
      "Confidential directives",
      "Release rules and check-ins",
      "Priority support",
    ],
  },
  {
    id: "lifetime",
    name: "Lifetime",
    price: "$499",
    cadence: "once",
    summary: "Family plan access for the life of the current product.",
    cta: "Choose Lifetime",
    features: [
      "Everything in Family",
      "One household, one payment",
      "Product updates for the current FamilyOS",
      "Priority support",
    ],
  },
];

export const comparison: { label: string; values: Record<PlanId, string> }[] = [
  { label: "Households", values: { free: "1", essential: "1", family: "1", lifetime: "1" } },
  { label: "Family members", values: { free: "5", essential: "15", family: "Unlimited", lifetime: "Unlimited" } },
  { label: "Documents and assets", values: { free: "Starter", essential: "Unlimited", family: "Unlimited", lifetime: "Unlimited" } },
  { label: "Emergency contacts", values: { free: "Yes", essential: "Yes", family: "Yes", lifetime: "Yes" } },
  { label: "Invitations", values: { free: "—", essential: "Yes", family: "Yes", lifetime: "Yes" } },
  { label: "Beneficiaries and nominees", values: { free: "—", essential: "Yes", family: "Yes", lifetime: "Yes" } },
  { label: "Legacy guides", values: { free: "—", essential: "Yes", family: "Yes", lifetime: "Yes" } },
  { label: "Confidential directives", values: { free: "—", essential: "—", family: "Yes", lifetime: "Yes" } },
  { label: "Release rules", values: { free: "—", essential: "—", family: "Yes", lifetime: "Yes" } },
  { label: "Readiness", values: { free: "Overview", essential: "Full", family: "Full", lifetime: "Full" } },
  { label: "Ask assistant", values: { free: "—", essential: "Yes", family: "Yes", lifetime: "Yes" } },
  { label: "Support", values: { free: "Community", essential: "Email", family: "Priority", lifetime: "Priority" } },
];

export const pricingFaqs = [
  {
    question: "When does billing start?",
    answer:
      "Paid plans open with the public launch. Join the waitlist to hear when Essential, Family, and Lifetime can be purchased. Introductory prices on this page are the planned launch prices.",
  },
  {
    question: "Can I move from Free to Family later?",
    answer:
      "Yes. A household can start on Free and move to Essential, Family, or Lifetime without recreating records.",
  },
  {
    question: "Is Lifetime a subscription?",
    answer:
      "No. Lifetime is a single payment for Family-plan access for the life of the current FamilyOS product, including updates to that product.",
  },
];
