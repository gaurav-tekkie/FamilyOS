import { CtaBanner } from "@/components/cta-banner";
import { PageIntro } from "@/components/page-intro";
import { ProductStage } from "@/components/product-stage";
import { Card, Container } from "@/components/ui";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Legacy",
  description: "Leave family guidance with legacy guides, confidential directives, release rules, executors, beneficiaries, and check-ins.",
  path: "/legacy",
});

const sections = [
  ["Legacy guides", "Plain instructions: how a bill is paid, where a record lives, what you want someone to do first."],
  ["Confidential directives", "Sealed instructions that stay private until the release conditions you saved are met."],
  ["Release rules", "You set the check-in and the approvals. FamilyOS does not invent a waiting period or turn release on for you."],
  ["Executors", "The person marked to follow the instructions, alongside the formal documents that live in the vault."],
  ["Beneficiaries", "Names you have actually chosen, shown without filling a blank with a guess."],
  ["Family instructions", "Guidance grouped so a business note, a financial note, and a personal wish do not collapse into one paragraph."],
  ["Check-ins", "A rhythm that shows you are still the person maintaining the plan. If you have not saved a rule, none is assumed."],
];

const uses = [
  ["Family guidance", "The conversation you would want a partner or adult child to be able to reread."],
  ["Business continuity", "Who to call about a shop, a practice, or a company the household depends on."],
  ["Financial instructions", "Which account pays which bill, and what should not be cancelled in a hurry."],
  ["Digital accounts", "Where the important logins are described, without pasting secrets into a chat."],
  ["Personal wishes", "Preferences you want known, written in your words."],
];

export default function LegacyPage() {
  return (
    <>
      <PageIntro
        eyebrow="Legacy"
        title="Your Voice, Even When You're Not There."
        body="Legacy in FamilyOS is guidance: guides, sealed directives, and the rules for when they can be read. It is not a funeral product. It is the practical voice of the household."
      />
      <Container className="grid items-start gap-10 py-16 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="grid gap-4 sm:grid-cols-2">
          {sections.map(([title, body]) => (
            <Card key={title}>
              <h2 className="font-serif text-xl text-navy-900 dark:text-white">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-ink/75 dark:text-navy-100/75">{body}</p>
            </Card>
          ))}
        </div>
        <img src="/illustrations/legacy.svg" alt="A written legacy guide" className="mb-6 w-full rounded-[1.75rem]" />
        <ProductStage initial="legacy" />
      </Container>
      <Container className="pb-8">
        <h2 className="font-serif text-3xl">Uses</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-5">
          {uses.map(([title, body]) => (
            <div key={title} className="rounded-3xl bg-navy-900 p-5 text-white">
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-navy-100/75">{body}</p>
            </div>
          ))}
        </div>
        <p className="mt-6 max-w-3xl text-sm text-ink/70 dark:text-navy-100/70">
          Archiving a guide or a sealed directive is permanent. Family members, contacts, documents, and assets can still be restored. FamilyOS records your wishes. It does not replace a will or a lawyer.
        </p>
      </Container>
      <CtaBanner title="Write the instruction once" secondary={{ href: "/security", label: "Read about access" }} />
    </>
  );
}
