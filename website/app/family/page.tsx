import { CtaBanner } from "@/components/cta-banner";
import { PageIntro } from "@/components/page-intro";
import { ProductStage } from "@/components/product-stage";
import { Card, Container } from "@/components/ui";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Family",
  description: "Create a household, invite members, name executors and emergency contacts, and keep continuity shared without sharing a password.",
  path: "/family",
});

const blocks = [
  ["Family creation", "A household is the boundary. Records, contacts, and instructions belong to it, and the people you add are visible in one list."],
  ["Members", "Each person can hold a name, nickname, relationship, mobile number, email, and the roles you choose: guardian, executor, or emergency contact."],
  ["Invitations", "Send an invitation when someone else should sign in as themselves. Revoke it if the plan changes before they join."],
  ["Executors", "Mark the person you would trust to follow instructions. The mark is a household record. Formal appointments still happen with the right documents."],
  ["Emergency contacts", "A phone saved on an emergency card becomes a contact the household can call. People who opt out stay off that list."],
  ["Shared continuity", "The point of a second member is simple: if you are not holding the phone, someone else can still open the household."],
];

export default function FamilyPage() {
  return (
    <>
      <PageIntro
        eyebrow="Family"
        title="The people, with their roles attached."
        body="FamilyOS starts with the household. Names, relationships, invitations, and responsibility live together so continuity is a shared object, not a private memory."
      >
        <img src="/illustrations/family.svg" alt="Sample family list with members, invitations, and shared continuity" className="mb-6 w-full rounded-[1.75rem]" />
        <ProductStage initial="family" />
      </PageIntro>
      <Container className="grid gap-4 py-16 md:grid-cols-2">
        {blocks.map(([title, body]) => (
          <Card key={title}>
            <h2 className="font-serif text-2xl text-navy-900 dark:text-white">{title}</h2>
            <p className="mt-3 text-sm leading-6 text-ink/75 dark:text-navy-100/75">{body}</p>
          </Card>
        ))}
      </Container>
      <CtaBanner title="Create the household first" body="Everything else in FamilyOS hangs from the people you add." />
    </>
  );
}
