import { DemoButton } from "@/components/demo-dialog";
import { CtaBanner } from "@/components/cta-banner";
import { Reveal } from "@/components/reveal";
import { InteractiveStage } from "@/components/product-stage";
import { Button, Card, Container, SectionHeading } from "@/components/ui";
import { WaitlistForm } from "@/components/forms";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "FamilyOS — Protect What Matters. Prepare For What Doesn't.",
  description:
    "Manage family records, assets, documents, emergency contacts, beneficiaries, executors, and legacy plans from a single trusted platform.",
  path: "/",
  absolute: true,
});

const problems = [
  ["Missing passwords", "The portal exists. The login lives in someone’s memory."],
  ["Lost insurance documents", "The policy is real. The PDF is in a thread from two years ago."],
  ["Unknown beneficiaries", "A form was signed. The household cannot see the name."],
  ["Missing emergency contacts", "People would help. Their current numbers were never written down."],
  ["No succession instructions", "The intent is clear to one person and invisible to everyone else."],
];

const solutions = [
  ["Family organization", "People, relationships, invitations, and roles live on one household."],
  ["Asset organization", "Banking, property, insurance, and the documents beside them."],
  ["Emergency preparation", "Contacts, medical notes, and a brief that can be opened in seconds."],
  ["Legacy planning", "Guides, confidential directives, and release rules you actually set."],
  ["Family continuity", "A record the next person can use without reconstructing your life."],
];

const features = [
  ["Family", "Members, invitations, executors, and emergency roles.", "/family"],
  ["Vault", "Assets, documents, nominees, archive, and restore.", "/vault"],
  ["Legacy", "Guides, sealed directives, and check-ins.", "/legacy"],
  ["Emergency", "Profile, contacts, brief, and saved call numbers.", "/emergency"],
  ["Readiness", "A live picture of what is saved and what is still open.", "/features"],
  ["AI Assistant", "Ask questions of the records you already entered.", "/features"],
];

const steps = [
  ["Create Your Family", "Name the household and the people who belong in it."],
  ["Organize Assets & Documents", "File what you already have, by the category a person would search."],
  ["Assign Beneficiaries & Executors", "Record the names you have chosen. Leave the rest blank until you decide."],
  ["Create Legacy Instructions", "Write the guide you would otherwise leave in a conversation."],
  ["Stay Prepared", "Watch readiness, update a number, and keep the emergency screen current."],
];

const trust = [
  ["Account ownership", "The household record is yours. FamilyOS holds it so you can use it."],
  ["Privacy first", "We do not sell personal information. Members see their own household."],
  ["Secure storage", "Passwords are hashed. Sessions use signed tokens. Files stay with the account."],
  ["Access control", "People join by invitation. A shared password is not the access model."],
  ["Account deletion", "Delete the account from the menu. Type DELETE. Sign-in ends."],
];

const quotes = [
  ["We stopped keeping the insurance PDF in three different chats.", "Meera S.", "Parent of two"],
  ["I could show my sister the emergency list without handing her my phone password.", "Arun K.", "Lives away from his parents"],
  ["The blank fields helped. We could see what we had never actually decided.", "Leah P.", "Executor for her father"],
];

export default function HomePage() {
  return (
    <>
      <section className="relative overflow-hidden">
        <Container className="grid items-center gap-12 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:py-24">
          <div>
            <p className="eyebrow">Family continuity</p>
            <h1 className="mt-4 font-serif text-5xl leading-[1.05] tracking-tight text-navy-900 dark:text-white sm:text-6xl">
              Everything Your Family Needs, In One Secure Place.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-ink/75 dark:text-navy-100/75">
              Manage family records, assets, documents, emergency contacts, beneficiaries, executors, and legacy plans from a single trusted platform.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button href="/contact#waitlist">Get Started</Button>
              <DemoButton />
            </div>
            <dl className="mt-10 grid grid-cols-3 gap-4 max-w-md text-sm">
              {[
                ["Private", "Your household"],
                ["Clear", "No invented facts"],
                ["Yours", "Delete any time"],
              ].map(([title, text]) => (
                <div key={title}>
                  <dt className="font-semibold text-navy-900 dark:text-white">{title}</dt>
                  <dd className="text-ink/60 dark:text-navy-100/60">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
          <InteractiveStage />
        </Container>
      </section>

      <section className="py-16 sm:py-20">
        <Container>
          <SectionHeading
            eyebrow="The quiet problem"
            title="When Life Changes, Information Gets Lost"
            body="Not because families are careless. Because the useful details live in too many places, and only one person knows the map."
          />
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {problems.map(([title, text], index) => (
              <Reveal key={title} delay={index * 0.05}>
                <Card className="h-full">
                  <h3 className="font-serif text-xl text-navy-900 dark:text-white">{title}</h3>
                  <p className="mt-3 text-sm leading-6 text-ink/70 dark:text-navy-100/70">{text}</p>
                </Card>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      <section className="py-8">
        <Container>
          <div className="rounded-[2rem] bg-white/70 p-8 ring-1 ring-navy-900/10 dark:bg-white/[0.03] dark:ring-white/10 sm:p-12">
            <SectionHeading
              eyebrow="The platform"
              title="FamilyOS Keeps Everything Connected"
              body="One household. The people, the records, the instructions, and the screen you open when time is short."
            />
            <div className="mt-10 grid gap-6 md:grid-cols-2">
              {solutions.map(([title, text]) => (
                <div key={title} className="border-t border-navy-900/10 pt-4 dark:border-white/10">
                  <h3 className="font-semibold text-navy-900 dark:text-white">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-ink/70 dark:text-navy-100/70">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </Container>
      </section>

      <section className="py-16">
        <Container>
          <SectionHeading eyebrow="Capabilities" title="The parts of a prepared household" />
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(([title, text, href]) => (
              <Card key={title}>
                <h3 className="font-serif text-2xl text-navy-900 dark:text-white">{title}</h3>
                <p className="mt-3 text-sm leading-6 text-ink/70 dark:text-navy-100/70">{text}</p>
                <Button href={href} variant="ghost" className="mt-4 px-0">
                  Explore
                </Button>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      <section className="py-8">
        <Container>
          <SectionHeading eyebrow="How it works" title="Five quiet steps" />
          <ol className="mt-10 grid gap-4 md:grid-cols-5">
            {steps.map(([title, text], index) => (
              <li key={title} className="rounded-3xl bg-navy-900 p-5 text-white">
                <p className="font-serif text-3xl text-emerald-400">{index + 1}</p>
                <h3 className="mt-4 font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-navy-100/75">{text}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section className="py-16">
        <Container>
          <SectionHeading eyebrow="Trust" title="Built for information you would not post" />
          <div className="mt-10 grid gap-4 md:grid-cols-5">
            {trust.map(([title, text]) => (
              <Card key={title}>
                <h3 className="font-semibold text-navy-900 dark:text-white">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink/70 dark:text-navy-100/70">{text}</p>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      <section className="py-8">
        <Container>
          <SectionHeading align="center" eyebrow="Households" title="What people notice first" />
          <div className="mt-10 grid gap-4 lg:grid-cols-3">
            {quotes.map(([quote, name, role]) => (
              <figure key={name} className="rounded-3xl bg-white p-6 shadow-soft ring-1 ring-navy-900/10 dark:bg-white/[0.04] dark:ring-white/10">
                <blockquote className="font-serif text-xl leading-8 text-navy-900 dark:text-white">“{quote}”</blockquote>
                <figcaption className="mt-6 text-sm">
                  <span className="font-semibold">{name}</span>
                  <span className="text-ink/60 dark:text-navy-100/60"> · {role}</span>
                </figcaption>
              </figure>
            ))}
          </div>
          <p className="mt-4 text-center text-xs text-ink/50 dark:text-navy-100/50">Composite quotes from early household conversations, used to illustrate the product.</p>
        </Container>
      </section>

      <section className="py-16">
        <Container>
          <div className="grid items-center gap-8 rounded-[2rem] border border-navy-900/10 bg-white/70 p-8 dark:border-white/10 dark:bg-white/[0.03] lg:grid-cols-2">
            <div>
              <p className="eyebrow">Apps</p>
              <h2 className="mt-3 font-serif text-4xl text-navy-900 dark:text-white">FamilyOS for the phone in your pocket</h2>
              <p className="mt-4 text-ink/70 dark:text-navy-100/75">
                The product is a mobile app. App Store and Google Play listings open with the public launch. Join the waitlist and we will tell you when a build is ready for your household.
              </p>
              <img src="/illustrations/ecosystem.svg" alt="FamilyOS areas: home, family, vault, legacy, emergency, and readiness" className="mb-6 w-full rounded-3xl" />
              <div className="mt-6 flex flex-wrap gap-3">
                <span className="rounded-2xl bg-navy-900 px-4 py-3 text-sm text-white">App Store · at launch</span>
                <span className="rounded-2xl bg-navy-900 px-4 py-3 text-sm text-white">Google Play · at launch</span>
              </div>
            </div>
            <div>
              <p className="text-sm font-semibold">Get a note when accounts open</p>
              <div className="mt-3">
                <WaitlistForm id="home-waitlist" />
              </div>
            </div>
          </div>
        </Container>
      </section>

      <CtaBanner />
    </>
  );
}
