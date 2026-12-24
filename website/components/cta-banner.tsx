import { Button, Container } from "./ui";

export function CtaBanner({
  title = "Protect Your Family Today",
  body = "Create the household record once. Keep it current. Give the right people a way to find it.",
  primary = { href: "/contact#waitlist", label: "Create Free Account" },
  secondary = { href: "/features", label: "See the product" },
}: {
  title?: string;
  body?: string;
  primary?: { href: string; label: string };
  secondary?: { href: string; label: string };
}) {
  return (
    <section className="py-8">
      <Container>
        <div className="overflow-hidden rounded-[2rem] bg-navy-900 px-6 py-12 text-white shadow-card sm:px-12">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">FamilyOS</p>
          <h2 className="mt-3 max-w-xl font-serif text-4xl tracking-tight">{title}</h2>
          <p className="mt-4 max-w-xl text-navy-100/80">{body}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button href={primary.href}>{primary.label}</Button>
            <Button href={secondary.href} variant="secondary">
              {secondary.label}
            </Button>
          </div>
        </div>
      </Container>
    </section>
  );
}
