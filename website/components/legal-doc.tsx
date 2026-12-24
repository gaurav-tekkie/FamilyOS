import { PageIntro } from "./page-intro";
import { Container } from "./ui";
import type { LegalSection } from "@/lib/legal";

export function LegalDocument({
  eyebrow,
  title,
  description,
  updated,
  sections,
}: {
  eyebrow: string;
  title: string;
  description: string;
  updated: string;
  sections: LegalSection[];
}) {
  return (
    <>
      <PageIntro eyebrow={eyebrow} title={title} body={description}>
        <p className="text-sm text-ink/60 dark:text-navy-100/60">Last updated {updated}</p>
      </PageIntro>
      <Container className="prose-legal max-w-3xl py-12">
        {sections.map((section) => (
          <section key={section.id} id={section.id}>
            <h2>{section.title}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            {section.bullets ? (
              <ul>
                {section.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
      </Container>
    </>
  );
}
