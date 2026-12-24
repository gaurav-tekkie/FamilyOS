import { Button, Container } from "@/components/ui";

export default function NotFound() {
  return (
    <Container className="py-24">
      <p className="eyebrow">404</p>
      <h1 className="mt-3 font-serif text-5xl text-navy-900 dark:text-white">This page is not in the household.</h1>
      <p className="mt-4 max-w-lg text-ink/70 dark:text-navy-100/75">The link may be old. The rest of FamilyOS is still here.</p>
      <div className="mt-8">
        <Button href="/">Back home</Button>
      </div>
    </Container>
  );
}
