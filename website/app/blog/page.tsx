import Link from "next/link";
import { PageIntro } from "@/components/page-intro";
import { Container } from "@/components/ui";
import { articles } from "@/lib/blog";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Blog",
  description: "Practical FamilyOS guides on emergency plans, digital records, executors, beneficiaries, and preparing for unexpected events.",
  path: "/blog",
});

export default function BlogPage() {
  return (
    <>
      <PageIntro
        eyebrow="Journal"
        title="Guides for ordinary preparation."
        body="Short articles on the decisions a household actually makes: who to call, what to store, and who is named."
      />
      <Container className="grid gap-4 py-16 md:grid-cols-2">
        {articles.map((article) => (
          <article key={article.slug} className="rounded-[1.75rem] border border-navy-900/10 bg-white/80 p-6 dark:border-white/10 dark:bg-white/[0.04]">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-400">{article.category}</p>
            <h2 className="mt-3 font-serif text-3xl text-navy-900 dark:text-white">
              <Link href={`/blog/${article.slug}`}>{article.title}</Link>
            </h2>
            <p className="mt-3 text-sm leading-6 text-ink/70 dark:text-navy-100/70">{article.description}</p>
            <p className="mt-4 text-xs text-ink/50 dark:text-navy-100/50">
              {article.date} · {article.readingMinutes} min
            </p>
          </article>
        ))}
      </Container>
    </>
  );
}
