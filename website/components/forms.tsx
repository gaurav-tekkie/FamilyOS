"use client";

import { useActionState } from "react";
import { submitMessage, type FormState } from "@/app/actions";

const initial: FormState = { ok: false, message: "" };

export function WaitlistForm({
  intent = "waitlist",
  id,
  onDark = false,
}: {
  intent?: "waitlist" | "newsletter";
  id?: string;
  onDark?: boolean;
}) {
  const [state, action, pending] = useActionState(submitMessage, initial);
  return (
    <form id={id} action={action} className="flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap">
      <input type="hidden" name="intent" value={intent} />
      <label className="sr-only" htmlFor={`${id ?? intent}-email`}>
        Email address
      </label>
      <input
        id={`${id ?? intent}-email`}
        name="email"
        type="email"
        required
        autoComplete="email"
        placeholder="you@family.com"
        className={`h-12 flex-1 rounded-full border px-4 text-sm outline-none ${onDark ? "border-white/15 bg-white/10 text-white placeholder:text-white/50" : "border-navy-900/10 bg-white text-navy-900 dark:border-white/15 dark:bg-navy-900 dark:text-white"}`}
      />
      <button
        type="submit"
        disabled={pending}
        className={`h-12 rounded-full px-5 text-sm font-semibold disabled:opacity-60 ${onDark ? "bg-emerald-400 text-navy-950" : "bg-navy-900 text-white dark:bg-white dark:text-navy-950"}`}
      >
        {pending ? "Sending…" : intent === "newsletter" ? "Subscribe" : "Join the waitlist"}
      </button>
      <FormNote state={state} />
    </form>
  );
}

export function ContactForm() {
  const [state, action, pending] = useActionState(submitMessage, initial);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="intent" value="contact" />
      <Field label="Name" name="name" autoComplete="name" />
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      <label className="block text-sm font-medium" htmlFor="topic">
        Topic
      </label>
      <select
        id="topic"
        name="topic"
        className="h-12 w-full rounded-2xl border border-navy-900/10 bg-white px-3 text-sm dark:border-white/15 dark:bg-navy-900"
        defaultValue="Product question"
      >
        <option>Product question</option>
        <option>Support</option>
        <option>Security</option>
        <option>Press</option>
        <option>Waitlist</option>
      </select>
      <label className="block text-sm font-medium" htmlFor="message">
        Message
      </label>
      <textarea
        id="message"
        name="message"
        required
        rows={5}
        className="w-full rounded-2xl border border-navy-900/10 bg-white px-3 py-3 text-sm dark:border-white/15 dark:bg-navy-900"
      />
      <button
        type="submit"
        disabled={pending}
        className="rounded-full bg-emerald-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Sending…" : "Send message"}
      </button>
      <FormNote state={state} />
    </form>
  );
}

function Field({
  label,
  name,
  type = "text",
  required,
  autoComplete,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  autoComplete?: string;
}) {
  return (
    <div>
      <label className="block text-sm font-medium" htmlFor={name}>
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        required={required}
        autoComplete={autoComplete}
        className="mt-1 h-12 w-full rounded-2xl border border-navy-900/10 bg-white px-3 text-sm dark:border-white/15 dark:bg-navy-900"
      />
    </div>
  );
}

function FormNote({ state }: { state: FormState }) {
  if (!state.message) return null;
  return (
    <p className={`basis-full text-sm ${state.ok ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-300"}`} role="status">
      {state.message}{" "}
      {state.mailto ? (
        <a className="underline" href={state.mailto}>
          Open email
        </a>
      ) : null}
    </p>
  );
}
