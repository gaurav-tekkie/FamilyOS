import { CtaBanner } from "@/components/cta-banner";
import { PageIntro } from "@/components/page-intro";
import { Card, Container } from "@/components/ui";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "About",
  description: "FamilyOS exists so a household can keep people, records, and instructions together with calm, private software.",
  path: "/about",
});

const roadmap = [
  ["Now", "Households, vault, legacy, emergency, readiness, and Ask on the mobile app."],
  ["Next", "Public launch on the App Store and Google Play, with Free and paid plans."],
  ["Then", "Clearer export, stronger sharing controls, and the compliance work described on the security page."],
];

export default function AboutPage() {
  return (
    <>
      <PageIntro
        eyebrow="About"
        title="A calmer place for the information a family already has."
        body="FamilyOS is a continuity platform. It helps a household organize assets, documents, people, emergency contacts, beneficiaries, executors, and instructions so a difficult day does not begin with a search."
      />
      <Container className="grid gap-6 py-16 lg:grid-cols-2">
        <Card>
          <h2 className="font-serif text-3xl">Mission</h2>
          <p className="mt-4 leading-7 text-ink/75 dark:text-navy-100/75">
            Make the practical life of a household findable by the people who are supposed to find it, without turning private records into a performance.
          </p>
        </Card>
        <Card>
          <h2 className="font-serif text-3xl">Vision</h2>
          <p className="mt-4 leading-7 text-ink/75 dark:text-navy-100/75">
            Every family can keep a living record of what matters: accurate when it is updated, quiet when it is not, and available to the right person in the moment it is needed.
          </p>
        </Card>
        <Card className="lg:col-span-2">
          <h2 className="font-serif text-3xl">Story</h2>
          <p className="mt-4 leading-7 text-ink/75 dark:text-navy-100/75">
            The product started from an ordinary problem. Important papers were real, and still nobody could produce them. Passwords lived in one person. Beneficiaries lived on a form in a drawer. Emergency numbers lived in a chat. FamilyOS is the attempt to give that mess a single, dignified home.
          </p>
          <p className="mt-4 leading-7 text-ink/75 dark:text-navy-100/75">
            We care about trust, family, continuity, preparedness, privacy, and simplicity. The interface should feel closer to a well-made notebook than to an insurance brochure. It should never invent a fact to look complete.
          </p>
        </Card>
        <Card className="lg:col-span-2">
          <h2 className="font-serif text-3xl">Why FamilyOS exists</h2>
          <p className="mt-4 leading-7 text-ink/75 dark:text-navy-100/75">
            Families already do this work. They do it late, across too many tools, and often alone. A dedicated product can hold the people and the records in the same place, show what is still blank, and stay out of the way until someone asks.
          </p>
        </Card>
      </Container>
      <Container className="pb-8">
        <h2 className="font-serif text-3xl">Product roadmap</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {roadmap.map(([when, text]) => (
            <li key={when} className="rounded-3xl bg-navy-900 p-6 text-white">
              <p className="text-sm text-emerald-400">{when}</p>
              <p className="mt-3 leading-7 text-navy-100/85">{text}</p>
            </li>
          ))}
        </ol>
      </Container>
      <CtaBanner title="Build the record with us" primary={{ href: "/contact", label: "Contact" }} secondary={{ href: "/blog", label: "Read the blog" }} />
    </>
  );
}
