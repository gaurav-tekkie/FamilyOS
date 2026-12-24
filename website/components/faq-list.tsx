"use client";

import { useMemo, useState } from "react";
import { faqCategories, faqs, type FaqCategory } from "@/lib/faqs";

export function FaqBrowser() {
  const [category, setCategory] = useState<FaqCategory | "All">("All");
  const visible = useMemo(
    () => (category === "All" ? faqs : faqs.filter((faq) => faq.category === category)),
    [category],
  );
  return (
    <div>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="FAQ categories">
        {(["All", ...faqCategories] as const).map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={category === item}
            onClick={() => setCategory(item)}
            className={`rounded-full px-3 py-1.5 text-sm ${category === item ? "bg-navy-900 text-white dark:bg-emerald-400 dark:text-navy-950" : "bg-white ring-1 ring-navy-900/10 dark:bg-white/5 dark:text-white dark:ring-white/15"}`}
          >
            {item}
          </button>
        ))}
      </div>
      <div className="mt-8 space-y-3">
        {visible.map((faq) => (
          <details key={faq.question} className="group rounded-2xl border border-navy-900/10 bg-white/80 px-5 py-4 open:shadow-soft dark:border-white/10 dark:bg-white/[0.04]">
            <summary className="cursor-pointer list-none font-medium text-navy-900 dark:text-white">
              <span className="mr-2 text-xs uppercase tracking-wide text-emerald-700 dark:text-emerald-400">{faq.category}</span>
              {faq.question}
            </summary>
            <p className="mt-3 text-sm leading-6 text-ink/75 dark:text-navy-100/75">{faq.answer}</p>
          </details>
        ))}
      </div>
    </div>
  );
}

export function FaqItems({ items }: { items: { question: string; answer: string }[] }) {
  return (
    <div className="space-y-3">
      {items.map((faq) => (
        <details key={faq.question} className="rounded-2xl border border-navy-900/10 bg-white/80 px-5 py-4 dark:border-white/10 dark:bg-white/[0.04]">
          <summary className="cursor-pointer font-medium">{faq.question}</summary>
          <p className="mt-3 text-sm leading-6 text-ink/75 dark:text-navy-100/75">{faq.answer}</p>
        </details>
      ))}
    </div>
  );
}
