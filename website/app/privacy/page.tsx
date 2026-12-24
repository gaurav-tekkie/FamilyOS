import { LegalDocument } from "@/components/legal-doc";
import { privacySections, privacyUpdated } from "@/lib/legal";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Privacy Policy",
  description: "How FamilyOS collects, uses, stores, and deletes personal information for the app and this website.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <LegalDocument
      eyebrow="Privacy"
      title="Privacy Policy"
      description="This policy explains what FamilyOS collects, why we use it, and how account deletion works. It is written for the current product."
      updated={privacyUpdated}
      sections={privacySections}
    />
  );
}
