import { FaqItems } from "@/components/faq-list";
import { JsonLd } from "@/components/json-ld";
import { PageIntro } from "@/components/page-intro";
import { Button, Card, Container } from "@/components/ui";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Delete FamilyOS Account",
  description: "Learn how to permanently delete your FamilyOS account and understand what happens to your data when your account is removed.",
  path: "/delete-account",
  absolute: true,
});

const happens = [
  "Your account is permanently deleted.",
  "Profile data tied to the account is deleted.",
  "Authentication access is removed, so the email or mobile number can no longer sign in.",
  "The account cannot be recovered from the app.",
  "Device sessions are signed out.",
];

const steps = [
  ["Sign in", "Open FamilyOS with the account you want to close."],
  ["Open Account Menu", "Use the account menu from inside the app."],
  ["Select Delete Account", "Choose Delete Account. Read the explanation on that sheet."],
  ["Type DELETE", "The button stays off until the confirmation matches DELETE exactly."],
  ["Confirm deletion", "Confirm. FamilyOS closes the account and signs you out."],
];

const questions = [
  {
    question: "Can I recover my account?",
    answer: "No. After you confirm deletion, the account cannot be signed into again and cannot be restored from the app.",
  },
  {
    question: "What happens to my family?",
    answer: "Your sign-in and profile access are removed. Other members keep their own accounts. Export or hand off anything the household still needs before you delete.",
  },
  {
    question: "What happens to my assets?",
    answer: "Deleting your account removes your access. Copy documents the household must keep before you confirm. FamilyOS is not a substitute for the original records held by a bank, insurer, or registry.",
  },
  {
    question: "What happens to invitations?",
    answer: "Invitations you sent that were not accepted are no longer backed by your account. Ask a remaining member to send a new invitation if someone still needs to join.",
  },
  {
    question: "How long does deletion take?",
    answer: "Sign-in ends when you confirm. Removal from active systems is immediate for authentication. Copies in backups are removed on the backup cycle, and we do not use them to sign you in.",
  },
];

export default function DeleteAccountPage() {
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebPage",
          name: "Delete FamilyOS Account",
          description: "Learn how to permanently delete your FamilyOS account and understand what happens to your data when your account is removed.",
        }}
      />
      <PageIntro
        eyebrow="Account"
        title="Delete Your FamilyOS Account"
        body="You remain in complete control of your data. FamilyOS allows you to permanently delete your account and associated personal information at any time."
      />
      <Container className="space-y-12 py-16">
        <section>
          <h2 className="font-serif text-3xl">What happens when you delete your account?</h2>
          <ul className="mt-6 grid gap-3 md:grid-cols-2">
            {happens.map((item) => (
              <li key={item} className="rounded-2xl border border-navy-900/10 bg-white/80 px-4 py-4 text-sm leading-6 dark:border-white/10 dark:bg-white/[0.04]">
                {item}
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="font-serif text-3xl">Before you continue</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {[
              ["Export important information", "Save copies of documents and notes the household still needs."],
              ["Check family access", "Make sure another member can reach what they are supposed to reach."],
              ["This action is permanent", "There is no restore for the account after you confirm."],
            ].map(([title, body]) => (
              <Card key={title}>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink/75 dark:text-navy-100/75">{body}</p>
              </Card>
            ))}
          </div>
        </section>
        <section>
          <h2 className="font-serif text-3xl">How to delete your account</h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-5">
            {steps.map(([title, body], index) => (
              <li key={title} className="rounded-3xl bg-navy-900 p-5 text-white">
                <p className="font-serif text-3xl text-emerald-400">{index + 1}</p>
                <h3 className="mt-3 font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-navy-100/80">{body}</p>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h2 className="font-serif text-3xl">Frequently asked questions</h2>
          <div className="mt-6">
            <FaqItems items={questions} />
          </div>
        </section>
        <section className="rounded-[2rem] bg-white p-8 ring-1 ring-navy-900/10 dark:bg-white/[0.04] dark:ring-white/10">
          <h2 className="font-serif text-3xl">Need help?</h2>
          <p className="mt-3 text-ink/75 dark:text-navy-100/75">Write to support before you delete if you are unsure what the household will lose.</p>
          <p className="mt-4 text-lg font-semibold">support@familyos.app</p>
          <div className="mt-6">
            <Button href="/contact">Contact support</Button>
          </div>
        </section>
        <section>
          <h2 className="font-serif text-3xl">Legal notice</h2>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-ink/75 dark:text-navy-100/75">
            Deletion is permanent. It removes your ability to sign in and your access to the information associated with the account. Confirm only when you have exported what you need and you understand the account cannot be recovered. See the privacy policy for how long residual backup copies may exist, and the terms for how closure works.
          </p>
        </section>
      </Container>
    </>
  );
}
