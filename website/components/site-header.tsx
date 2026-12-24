"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { companyLinks, productLinks } from "@/lib/site";
import { IconClose, IconMenu } from "./icons";
import { ThemeToggle } from "./theme";

export function SiteHeader() {
  const pathname = usePathname();
  const [mobile, setMobile] = useState(false);
  const [menu, setMenu] = useState<"product" | "company" | null>(null);
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setMobile(false);
    setMenu(null);
  }

  useEffect(() => {
    if (!mobile) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobile(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobile]);

  return (
    <header className="sticky top-0 z-40 border-b border-navy-900/10 bg-paper/80 backdrop-blur-xl dark:border-white/10 dark:bg-navy-950/80">
      <div className="mx-auto flex h-16 max-w-page items-center justify-between gap-3 px-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight text-navy-900 dark:text-white">
          <Mark />
          FamilyOS
        </Link>
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
          <Mega label="Product" open={menu === "product"} onOpen={() => setMenu("product")} onClose={() => setMenu(null)} links={productLinks} />
          <Mega label="Company" open={menu === "company"} onOpen={() => setMenu("company")} onClose={() => setMenu(null)} links={companyLinks} />
          <NavLink href="/pricing" current={pathname === "/pricing"}>
            Pricing
          </NavLink>
          <NavLink href="/security" current={pathname === "/security"}>
            Security
          </NavLink>
        </nav>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link
            href="/contact#waitlist"
            className="hidden rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 sm:inline-flex dark:bg-emerald-400 dark:text-navy-950"
          >
            Get Started
          </Link>
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-navy-900/10 lg:hidden dark:border-white/15"
            aria-expanded={mobile}
            aria-controls="mobile-menu"
            onClick={() => setMobile((open) => !open)}
          >
            <span className="sr-only">{mobile ? "Close menu" : "Open menu"}</span>
            {mobile ? <IconClose /> : <IconMenu />}
          </button>
        </div>
      </div>
      {mobile ? (
        <div id="mobile-menu" className="border-t border-navy-900/10 bg-paper px-5 py-4 lg:hidden dark:border-white/10 dark:bg-navy-950">
          <p className="eyebrow">Product</p>
          <ul className="mt-2 space-y-1">
            {productLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="block rounded-xl px-2 py-2 text-sm hover:bg-navy-900/5 dark:hover:bg-white/5">
                  {link.title}
                </Link>
              </li>
            ))}
          </ul>
          <p className="eyebrow mt-4">Company</p>
          <ul className="mt-2 space-y-1">
            {companyLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="block rounded-xl px-2 py-2 text-sm hover:bg-navy-900/5 dark:hover:bg-white/5">
                  {link.title}
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/contact#waitlist" className="mt-4 inline-flex rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">
            Get Started
          </Link>
        </div>
      ) : null}
    </header>
  );
}

function NavLink({ href, current, children }: { href: string; current: boolean; children: string }) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={`rounded-full px-3 py-2 text-sm font-medium ${current ? "bg-navy-900 text-white dark:bg-white dark:text-navy-950" : "text-navy-900 hover:bg-navy-900/5 dark:text-white dark:hover:bg-white/10"}`}
    >
      {children}
    </Link>
  );
}

function Mega({
  label,
  open,
  onOpen,
  onClose,
  links,
}: {
  label: string;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  links: readonly { href: string; title: string; text: string }[];
}) {
  return (
    <div className="relative" onMouseEnter={onOpen} onMouseLeave={onClose}>
      <button
        type="button"
        className="rounded-full px-3 py-2 text-sm font-medium text-navy-900 hover:bg-navy-900/5 dark:text-white dark:hover:bg-white/10"
        aria-expanded={open}
        onClick={() => (open ? onClose() : onOpen())}
      >
        {label}
      </button>
      {open ? (
        <div className="absolute left-0 top-full z-50 w-[28rem] pt-3">
          <ul className="grid grid-cols-2 gap-1 rounded-3xl border border-navy-900/10 bg-white p-3 shadow-card dark:border-white/10 dark:bg-navy-900">
            {links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="block rounded-2xl px-3 py-3 hover:bg-paper dark:hover:bg-white/5" onClick={onClose}>
                  <span className="block text-sm font-semibold text-navy-900 dark:text-white">{link.title}</span>
                  <span className="mt-1 block text-xs leading-5 text-ink/65 dark:text-navy-100/70">{link.text}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function Mark() {
  return (
    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-navy-900 text-sm font-serif text-emerald-400 dark:bg-emerald-400 dark:text-navy-950">
      F
    </span>
  );
}
