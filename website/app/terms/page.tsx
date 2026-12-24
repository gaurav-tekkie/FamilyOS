import { LegalDocument } from "@/components/legal-doc";
import { termsSections, termsUpdated } from "@/lib/legal";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Terms of Service",
  description: "The terms that govern use of FamilyOS, including your content, acceptable use, plans, and account closure.",
  path: "/terms",
});

export default function TermsPage() {
  return (
    <LegalDocument
      eyebrow="Terms"
      title="Terms of Service"
      description="These terms cover the FamilyOS app and website. They are the rules for accounts, content, and closing an account."
      updated={termsUpdated}
      sections={termsSections}
    />
  );
}
