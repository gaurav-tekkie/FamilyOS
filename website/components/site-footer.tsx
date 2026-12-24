import Link from "next/link";
import { footer, site } from "@/lib/site";
import { WaitlistForm } from "./forms";

export function SiteFooter() {
  return (
    <footer className="border-t border-navy-900/10 bg-navy-900 text-navy-50 dark:border-white/10">
      <div className="mx-auto grid max-w-page gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[1.3fr_1fr_1fr_1fr]">
        <div>
          <p className="font-serif text-2xl text-white">FamilyOS</p>
          <p className="mt-3 max-w-xs text-sm leading-6 text-navy-100/80">{site.tagline}</p>
          <div className="mt-6">
            <p className="text-sm font-semibold text-white">Notes for households</p>
            <p className="mt-1 text-xs text-navy-100/70">Occasional product notes. No daily mail.</p>
            <div className="mt-3">
              <WaitlistForm intent="newsletter" id="footer-newsletter" onDark />
            </div>
          </div>
        </div>
        {Object.entries(footer).map(([title, links]) => (
          <div key={title}>
            <p className="text-sm font-semibold text-white">{title}</p>
            <ul className="mt-3 space-y-2">
              {links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-sm text-navy-100/80 hover:text-white">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-page flex-col gap-3 px-5 py-5 text-xs text-navy-100/70 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>© {new Date().getFullYear()} FamilyOS. All rights reserved.</p>
          <ul className="flex gap-4">
            {site.socials.map((social) => (
              <li key={social.label}>
                <a href={social.href} className="hover:text-white" rel="noreferrer">
                  {social.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
