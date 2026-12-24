import { CtaBanner } from "@/components/cta-banner";
import { PageIntro } from "@/components/page-intro";
import { ProductStage } from "@/components/product-stage";
import { Card, Container } from "@/components/ui";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Features",
  description: "Family management, shared access, invitations, emergency contacts, readiness, and Ask — the FamilyOS platform in one view.",
  path: "/features",
});

const sections = [
  ["Family Management", "Create a household, add members, and keep relationships, phones, and emails with the person they belong to.", "family"],
  ["Shared Access", "People who should see the household join as members. Access follows the account, not a forwarded password.", "family"],
  ["Invitations", "Invite someone in. Revoke an invitation that has not been used. The household stays a list of real people.", "family"],
  ["Emergency Contacts", "Named contacts with phones, including contacts linked to a family member. Opt-out stays off the roster.", "emergency"],
  ["Family Profiles", "Roles such as guardian, executor, and emergency contact sit on the person, so the household can see responsibility at a glance.", "family"],
  ["Readiness Tracking", "Home and the vault show how complete the picture is, from the records saved now rather than a stale number.", "readiness"],
  ["AI Assistance", "Ask searches the household you saved and points back at the records. It does not fill gaps with guesses.", "home"],
] as const;

export default function FeaturesPage() {
  return (
    <>
      <PageIntro
        eyebrow="Platform"
        title="Everything the household needs, kept in character."
        body="FamilyOS is a small set of places with a clear job: people, records, instructions, emergencies, and a way to ask what you already stored."
      />
      <Container className="space-y-16 py-16">
        {sections.map(([title, body, screen], index) => (
          <article key={title} className="grid items-center gap-8 lg:grid-cols-2">
            <div className={index % 2 ? "lg:order-2" : ""}>
              <h2 className="font-serif text-3xl text-navy-900 dark:text-white">{title}</h2>
              <p className="mt-4 text-base leading-7 text-ink/75 dark:text-navy-100/75">{body}</p>
            </div>
            <ProductStage initial={screen} compact />
          </article>
        ))}
        <div className="grid gap-4 md:grid-cols-3">
          {[
            ["No invented defaults", "If a release rule, a phone, or a nominee was not saved, the product says so."],
            ["Archive with intent", "Documents and people can be restored. Guides and sealed directives, once archived, stay archived."],
            ["One emergency surface", "Calls use the numbers you saved. There is no placeholder emergency number."],
          ].map(([title, body]) => (
            <Card key={title}>
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-ink/70 dark:text-navy-100/70">{body}</p>
            </Card>
          ))}
        </div>
      </Container>
      <CtaBanner title="See it with your own household" primary={{ href: "/contact#waitlist", label: "Join the waitlist" }} />
    </>
  );
}
