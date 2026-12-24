import { CtaBanner } from "@/components/cta-banner";
import { FaqItems } from "@/components/faq-list";
import { PageIntro } from "@/components/page-intro";
import { Button, Container } from "@/components/ui";
import { comparison, plans, pricingFaqs } from "@/lib/pricing";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Pricing",
  description: "FamilyOS plans: Free, Essential, Family, and Lifetime. Family is the household plan most people choose.",
  path: "/pricing",
});

export default function PricingPage() {
  return (
    <>
      <PageIntro
        eyebrow="Pricing"
        title="A plan for the household, not a maze of add-ons."
        body="Start free. Move to Essential, Family, or Lifetime when the household needs shared access and legacy tools. Paid checkout opens with the public launch."
      />
      <Container className="py-16">
        <div className="grid gap-4 lg:grid-cols-4">
          {plans.map((plan) => (
            <article
              key={plan.id}
              className={`flex flex-col rounded-[1.75rem] border p-6 ${plan.popular ? "border-emerald-600 bg-navy-900 text-white shadow-card" : "border-navy-900/10 bg-white dark:border-white/10 dark:bg-white/[0.04]"}`}
            >
              {plan.popular ? <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-400">Most popular</p> : <p className="text-xs uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-400">Plan</p>}
              <h2 className="mt-3 font-serif text-3xl">{plan.name}</h2>
              <p className="mt-4 font-serif text-4xl">
                {plan.price} <span className="font-sans text-sm font-normal opacity-70">{plan.cadence}</span>
              </p>
              <p className={`mt-3 text-sm leading-6 ${plan.popular ? "text-navy-100/80" : "text-ink/70 dark:text-navy-100/70"}`}>{plan.summary}</p>
              <ul className="mt-6 flex-1 space-y-2 text-sm">
                {plan.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
              <Button href="/contact#waitlist" variant={plan.popular ? "primary" : "secondary"} className="mt-8">
                {plan.cta}
              </Button>
            </article>
          ))}
        </div>
        <p className="mt-6 text-sm text-ink/60 dark:text-navy-100/60">
          Prices are planned launch prices in US dollars and may change before billing opens. Plan limits apply when subscriptions are available. The current preview may not enforce every limit yet.
        </p>
        <div className="mt-12 overflow-x-auto rounded-3xl border border-navy-900/10 dark:border-white/10">
          <table className="min-w-[720px] w-full text-left text-sm">
            <thead className="bg-navy-900 text-white">
              <tr>
                <th className="px-4 py-3 font-medium">Compare</th>
                {plans.map((plan) => (
                  <th key={plan.id} className="px-4 py-3 font-medium">
                    {plan.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {comparison.map((row) => (
                <tr key={row.label} className="border-t border-navy-900/10 dark:border-white/10">
                  <th className="px-4 py-3 font-medium">{row.label}</th>
                  {plans.map((plan) => (
                    <td key={plan.id} className="px-4 py-3 text-ink/75 dark:text-navy-100/75">
                      {row.values[plan.id]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-16 max-w-3xl">
          <h2 className="font-serif text-3xl">Pricing questions</h2>
          <div className="mt-6">
            <FaqItems items={pricingFaqs} />
          </div>
        </div>
      </Container>
      <CtaBanner title="Start on Free" body="Join the waitlist and we will open the household when your platform is ready." />
    </>
  );
}
