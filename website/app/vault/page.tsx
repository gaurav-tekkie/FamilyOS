import { CtaBanner } from "@/components/cta-banner";
import { PageIntro } from "@/components/page-intro";
import { ProductStage } from "@/components/product-stage";
import { Card, Container } from "@/components/ui";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Vault",
  description: "Keep financial assets, documents, nominees, and beneficiaries accessible by category, with archive and recovery for records you still need.",
  path: "/vault",
});

const categories = ["Banking", "Insurance", "Property", "Medical", "Identity", "Education", "Legal"];

export default function VaultPage() {
  return (
    <>
      <PageIntro
        eyebrow="Vault"
        title="Everything Important. Always Accessible."
        body="The vault is where a household keeps financial assets and the documents that explain them. Categories match the way people search, and empty fields stay empty until you save them."
      />
      <Container className="grid items-start gap-10 py-16 lg:grid-cols-2">
        <div className="space-y-6">
          {[
            ["Financial assets", "Bank accounts, insurance, property, loans, and the other holdings you want a name on."],
            ["Documents", "Upload the file and keep its type beside it. Open it in the app when you need the original."],
            ["Nominees", "Record the person named on an asset so the household is not guessing from memory."],
            ["Beneficiaries", "See who an asset points to, next to the institution and the note you wrote."],
            ["Archive and recovery", "Archive a document or asset you are not using. Restore it if you still need it. Permanent removal is a separate, explicit action."],
          ].map(([title, body]) => (
            <div key={title}>
              <h2 className="font-semibold text-navy-900 dark:text-white">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-ink/75 dark:text-navy-100/75">{body}</p>
            </div>
          ))}
        </div>
        <img src="/illustrations/vault.svg" alt="Vault categories including banking, insurance, property, medical, identity, and legal" className="mb-6 w-full rounded-[1.75rem]" />
        <ProductStage initial="vault" />
      </Container>
      <Container className="pb-16">
        <h2 className="font-serif text-3xl text-navy-900 dark:text-white">Categories</h2>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((category) => (
            <Card key={category}>
              <h3 className="font-serif text-xl">{category}</h3>
              <p className="mt-2 text-sm text-ink/65 dark:text-navy-100/65">Grouped so a policy does not sit on top of a school record.</p>
            </Card>
          ))}
        </div>
      </Container>
      <CtaBanner title="Put the first document somewhere findable" />
    </>
  );
}
