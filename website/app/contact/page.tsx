import { ContactForm, WaitlistForm } from "@/components/forms";
import { PageIntro } from "@/components/page-intro";
import { Card, Container } from "@/components/ui";
import { site } from "@/lib/site";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Contact",
  description: "Contact FamilyOS for support, product questions, or the waitlist. Email support@familyos.app.",
  path: "/contact",
});

export default function ContactPage() {
  return (
    <>
      <PageIntro
        eyebrow="Contact"
        title="We read every note."
        body="Support, press, security questions, and the waitlist all come through here. If the form cannot deliver yet, it will prepare an email to the same address."
      />
      <Container className="grid gap-8 py-16 lg:grid-cols-[1.1fr_0.9fr]">
        <Card>
          <h2 className="font-serif text-3xl">Send a message</h2>
          <div className="mt-6">
            <ContactForm />
          </div>
        </Card>
        <div className="space-y-4">
          <Card id="waitlist">
            <h2 className="font-serif text-3xl">Waitlist</h2>
            <p className="mt-3 text-sm leading-6 text-ink/70 dark:text-navy-100/70">
              Join for a note when accounts and store listings open. No daily mail.
            </p>
            <div className="mt-4">
              <WaitlistForm id="contact-waitlist" />
            </div>
          </Card>
          <Card>
            <h2 className="font-semibold">Support</h2>
            <p className="mt-2 text-sm">
              <a className="underline" href={`mailto:${site.supportEmail}`}>
                {site.supportEmail}
              </a>
            </p>
            <p className="mt-4 text-sm font-semibold">Social</p>
            <ul className="mt-2 space-y-1 text-sm">
              {site.socials.map((social) => (
                <li key={social.label}>
                  <a className="underline" href={social.href} rel="noreferrer">
                    {social.label}
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm leading-6 text-ink/70 dark:text-navy-100/70">
              For account deletion steps, use the delete-account page. For privacy requests, mention that in the subject.
            </p>
          </Card>
        </div>
      </Container>
    </>
  );
}
