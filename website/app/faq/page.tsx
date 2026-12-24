import { CtaBanner } from "@/components/cta-banner";
import { FaqBrowser } from "@/components/faq-list";
import { JsonLd } from "@/components/json-ld";
import { PageIntro } from "@/components/page-intro";
import { Container } from "@/components/ui";
import { faqs } from "@/lib/faqs";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "FAQ",
  description: "Answers about FamilyOS households, the vault, legacy instructions, security, emergency mode, Ask, and pricing.",
  path: "/faq",
});

export default function FaqPage() {
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqs.map((faq) => ({
            "@type": "Question",
            name: faq.question,
            acceptedAnswer: { "@type": "Answer", text: faq.answer },
          })),
        }}
      />
      <PageIntro
        eyebrow="FAQ"
        title="Straight answers, grouped the way the product is grouped."
        body="Thirty-two questions across general use, family, vault, legacy, security, emergency, Ask, and pricing."
      />
      <Container className="py-16">
        <FaqBrowser />
      </Container>
      <CtaBanner title="Still looking?" primary={{ href: "/contact", label: "Contact support" }} secondary={{ href: "/security", label: "Security" }} />
    </>
  );
}
