import { CtaBanner } from "@/components/cta-banner";
import { PageIntro } from "@/components/page-intro";
import { ProductStage } from "@/components/product-stage";
import { Card, Container } from "@/components/ui";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Emergency",
  description: "Open critical family information in seconds: emergency profile, contacts, a brief, medical notes, and guidance grounded in your records.",
  path: "/emergency",
});

const features = [
  ["Emergency profile", "The household’s urgent view: who to reach and which numbers were saved, without the rest of the app in the way."],
  ["Emergency contacts", "Named people with phones. A question about who has a number returns only those contacts."],
  ["Emergency brief", "A short read of the records you stored, so someone can brief a clinician or a relative without scrolling the whole vault."],
  ["Medical information", "Notes, an ambulance number, and an address. After the first save, those inputs stay tucked away until you edit them."],
  ["AI emergency guidance", "Ask can find a contact or a note you saved. It cannot dispatch help, and it will not invent a phone number."],
];

export default function EmergencyPage() {
  return (
    <>
      <PageIntro
        eyebrow="Emergency"
        title="Critical Information In Seconds."
        body="Emergency mode is a calm screen for a hard minute. It shows what you prepared: contacts, medical notes, and the calls you chose. It does not pretend to be the emergency services."
      />
      <Container className="grid items-start gap-10 py-16 lg:grid-cols-2">
        <div className="space-y-4">
          {features.map(([title, body]) => (
            <Card key={title}>
              <h2 className="font-serif text-2xl">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-ink/75 dark:text-navy-100/75">{body}</p>
            </Card>
          ))}
        </div>
        <div className="space-y-4">
          <img src="/illustrations/emergency.svg" alt="Emergency screen with a primary contact" className="w-full rounded-[1.75rem]" />
          <ProductStage initial="emergency" />
          <p className="text-sm leading-6 text-ink/70 dark:text-navy-100/70">
            Call Ambulance uses the ambulance number saved on the household. Call Emergency Number uses the primary emergency contact. If a number was not saved, the button does not dial a guess.
          </p>
        </div>
      </Container>
      <CtaBanner title="Save the numbers before you need them" primary={{ href: "/contact#waitlist", label: "Get Started" }} secondary={{ href: "/blog/how-to-build-a-family-emergency-plan", label: "Read the guide" }} />
    </>
  );
}
