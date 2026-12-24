"use client";

import { useEffect, useState } from "react";
import { InteractiveStage } from "./product-stage";

const steps = [
  "Home shows readiness, recent records, and what still needs a name.",
  "Family holds the people, roles, and invitations.",
  "Vault keeps assets and documents in categories, with nominees beside them.",
  "Legacy stores guides, sealed directives, and the release rule you actually saved.",
  "Emergency puts contacts, the ambulance number, and a short brief on one screen.",
];

export function DemoButton() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setStep(0);
          setOpen(true);
        }}
        className="inline-flex items-center justify-center rounded-full bg-white px-5 py-3 text-sm font-semibold text-navy-900 ring-1 ring-navy-900/10 hover:bg-navy-50 dark:bg-white/5 dark:text-white dark:ring-white/15"
      >
        Watch Demo
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy-950/70 p-4 sm:items-center" role="presentation" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="demo-title"
            className="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-[1.75rem] bg-paper p-5 shadow-card dark:bg-navy-950 sm:p-7"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow">Product walkthrough</p>
                <h2 id="demo-title" className="mt-2 font-serif text-3xl text-navy-900 dark:text-white">
                  A minute inside FamilyOS
                </h2>
              </div>
              <button type="button" className="rounded-full px-3 py-1 text-sm ring-1 ring-navy-900/15 dark:ring-white/20" onClick={() => setOpen(false)}>
                Close
              </button>
            </div>
            <p className="mt-4 text-sm leading-6 text-ink/75 dark:text-navy-100/75">{steps[step]}</p>
            <div className="mt-4 flex gap-2">
              <button type="button" className="rounded-full bg-navy-900 px-4 py-2 text-sm text-white dark:bg-white dark:text-navy-950" onClick={() => setStep((value) => Math.min(steps.length - 1, value + 1))} disabled={step === steps.length - 1}>
                Next
              </button>
              <button type="button" className="rounded-full px-4 py-2 text-sm ring-1 ring-navy-900/15 dark:ring-white/20" onClick={() => setStep((value) => Math.max(0, value - 1))} disabled={step === 0}>
                Back
              </button>
            </div>
            <div className="mt-6">
              <InteractiveStage />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
