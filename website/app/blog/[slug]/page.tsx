import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/json-ld";
import { Container } from "@/components/ui";
import { articles, getArticle } from "@/lib/blog";
import { site } from "@/lib/site";

export function generateStaticParams() {
  return articles.map((article) => ({ slug: article.slug }));
}

export function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return params.then(({ slug }) => {
    const article = getArticle(slug);
    if (!article) return { title: "Article" };
    return {
      title: article.title,
      description: article.description,
      alternates: { canonical: `/blog/${article.slug}` },
      openGraph: {
        title: article.title,
        description: article.description,
        type: "article",
        url: `/blog/${article.slug}`,
        publishedTime: article.date,
      },
      twitter: { card: "summary_large_image", title: article.title, description: article.description },
    };
  });
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) notFound();
  const others = articles.filter((item) => item.slug !== article.slug).slice(0, 2);

  return (
    <article>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BlogPosting",
          headline: article.title,
          description: article.description,
          datePublished: article.date,
          author: { "@type": "Organization", name: site.name },
          publisher: { "@type": "Organization", name: site.name },
          mainEntityOfPage: new URL(`/blog/${article.slug}`, site.url).toString(),
        }}
      />
      <Container className="max-w-3xl py-16">
        <p className="eyebrow">{article.category}</p>
        <h1 className="mt-3 font-serif text-4xl tracking-tight text-navy-900 dark:text-white sm:text-5xl">{article.title}</h1>
        <p className="mt-4 text-sm text-ink/60 dark:text-navy-100/60">
          {article.date} · {article.readingMinutes} minute read · FamilyOS
        </p>
        <div className="mt-10 space-y-8">
          {article.sections.map((section) => (
            <section key={section.heading ?? section.paragraphs[0]}>
              {section.heading ? <h2 className="font-serif text-2xl text-navy-900 dark:text-white">{section.heading}</h2> : null}
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph} className="mt-3 text-base leading-8 text-ink/80 dark:text-navy-100/80">
                  {paragraph}
                </p>
              ))}
            </section>
          ))}
        </div>
        <div className="mt-12 border-t border-navy-900/10 pt-8 dark:border-white/10">
          <h2 className="font-semibold">Continue</h2>
          <ul className="mt-3 space-y-2">
            {others.map((item) => (
              <li key={item.slug}>
                <Link className="underline" href={`/blog/${item.slug}`}>
                  {item.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </Container>
    </article>
  );
}
