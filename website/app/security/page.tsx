import Link from "next/link";
import { CtaBanner } from "@/components/cta-banner";
import { PageIntro } from "@/components/page-intro";
import { Card, Container } from "@/components/ui";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Security",
  description: "How FamilyOS handles sign-in, access, privacy, storage, account ownership, and account deletion.",
  path: "/security",
});

const items = [
  ["Authentication", "Sign in with the email or mobile number on the account and a password. Passwords are hashed. Sessions use signed access and refresh tokens, and signing out ends that device session."],
  ["Authorization", "API requests require a valid session. Household data is loaded for the signed-in member’s family. A token for one account is not a key to another household."],
  ["Access controls", "Invitations add a person. Revoking an invitation or removing membership is how access changes. Emergency opt-out keeps someone off the emergency roster."],
  ["Privacy", "We do not sell personal information. Marketing pages describe the product. The app shows your records to your household. Details are in the privacy policy."],
  ["Storage", "Documents are stored for the household and opened through the app. Treat FamilyOS as a working copy and keep originals where the law or a provider requires them."],
  ["Account ownership", "You own the information you enter. You can update it, and you can remove your account. Export anything the household still needs before you delete."],
  ["Account deletion", "From the account menu, choose Delete Account, type DELETE, and confirm. Sign-in is removed and sessions are signed out. Read the full explanation on the delete-account page."],
];

export default function SecurityPage() {
  return (
    <>
      <PageIntro
        eyebrow="Security"
        title="Private by design, honest about what is still ahead."
        body="FamilyOS is built so a household’s records stay with that household. This page describes the controls in the product today, and the compliance goals we have not claimed yet."
      />
      <Container className="grid gap-4 py-16 md:grid-cols-2">
        {items.map(([title, body]) => (
          <Card key={title}>
            <h2 className="font-serif text-2xl">{title}</h2>
            <p className="mt-3 text-sm leading-6 text-ink/75 dark:text-navy-100/75">{body}</p>
          </Card>
        ))}
        <Card className="md:col-span-2">
          <h2 className="font-serif text-2xl">Future compliance goals</h2>
          <p className="mt-3 text-sm leading-6 text-ink/75 dark:text-navy-100/75">
            Independent audits, formal encryption-at-rest certification, and published compliance reports are goals for the hosted service. They are not claims we make today. When a control is finished, we will describe the control we actually shipped.
          </p>
          <p className="mt-4 text-sm">
            <Link className="underline" href="/privacy">
              Privacy policy
            </Link>
            {" · "}
            <Link className="underline" href="/delete-account">
              Delete your account
            </Link>
            {" · "}
            <a className="underline" href="mailto:support@familyos.app">
              support@familyos.app
            </a>
          </p>
        </Card>
      </Container>
      <CtaBanner title="Questions about a record?" primary={{ href: "/contact", label: "Contact support" }} secondary={{ href: "/faq", label: "Read the FAQ" }} />
    </>
  );
}
