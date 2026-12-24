import Link from "next/link";
import type { ReactNode } from "react";

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-page px-5 sm:px-8 ${className}`}>{children}</div>;
}

export function SectionHeading({
  eyebrow,
  title,
  body,
  align = "left",
}: {
  eyebrow?: string;
  title: string;
  body?: string;
  align?: "left" | "center";
}) {
  const centered = align === "center";
  return (
    <div className={centered ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h2 className="mt-3 font-serif text-3xl tracking-tight text-navy-900 dark:text-white sm:text-4xl">{title}</h2>
      {body ? <p className="mt-4 text-base leading-7 text-ink/70 dark:text-navy-100/75 sm:text-lg">{body}</p> : null}
    </div>
  );
}

const buttonStyles = {
  primary:
    "bg-emerald-600 text-white shadow-soft hover:bg-emerald-700 dark:bg-emerald-500 dark:text-navy-950 dark:hover:bg-emerald-400",
  secondary:
    "bg-white text-navy-900 ring-1 ring-navy-900/10 hover:bg-navy-50 dark:bg-white/5 dark:text-white dark:ring-white/15 dark:hover:bg-white/10",
  ghost: "text-navy-900 hover:bg-navy-900/5 dark:text-white dark:hover:bg-white/10",
} as const;

export function Button({
  href,
  children,
  variant = "primary",
  className = "",
}: {
  href: string;
  children: ReactNode;
  variant?: keyof typeof buttonStyles;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold transition ${buttonStyles[variant]} ${className}`}
    >
      {children}
    </Link>
  );
}

export function Card({ children, className = "", id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <div
      id={id}
      className={`rounded-3xl border border-navy-900/10 bg-white/80 p-6 shadow-soft backdrop-blur dark:border-white/10 dark:bg-white/[0.04] ${className}`}
    >
      {children}
    </div>
  );
}
