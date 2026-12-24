"use client";

import { useState } from "react";

const screens = [
  {
    id: "home",
    label: "Home",
    title: "Good evening",
    subtitle: "The household at a glance",
  },
  {
    id: "family",
    label: "Family",
    title: "Mehra household",
    subtitle: "4 people · 1 invitation open",
  },
  {
    id: "vault",
    label: "Vault",
    title: "Vault",
    subtitle: "Assets and documents",
  },
  {
    id: "legacy",
    label: "Legacy",
    title: "Legacy",
    subtitle: "Guides and release rules",
  },
  {
    id: "emergency",
    label: "Emergency",
    title: "Emergency",
    subtitle: "Critical information",
  },
  {
    id: "readiness",
    label: "Readiness",
    title: "Readiness",
    subtitle: "What is still open",
  },
] as const;

export type ScreenId = (typeof screens)[number]["id"];

export function ProductStage({ initial = "home", compact = false }: { initial?: ScreenId; compact?: boolean }) {
  const active = screens.find((screen) => screen.id === initial) ?? screens[0];
  return (
    <figure className="w-full" aria-label="FamilyOS product preview">
      <div className="overflow-hidden rounded-[1.75rem] border border-navy-900/10 bg-navy-900 shadow-card dark:border-white/10">
        <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
          <p className="ml-2 text-xs text-white/60">FamilyOS · {active.label}</p>
        </div>
        <div className={`grid gap-4 p-4 sm:p-5 ${compact ? "" : "lg:grid-cols-[148px_1fr]"}`}>
          {compact ? null : (
            <ul className="hidden gap-1 lg:grid" aria-hidden>
              {screens.map((screen) => (
                <li
                  key={screen.id}
                  className={`rounded-2xl px-3 py-2 text-sm ${screen.id === active.id ? "bg-white/10 text-white" : "text-white/50"}`}
                >
                  {screen.label}
                </li>
              ))}
            </ul>
          )}
          <div className="rounded-2xl bg-[#F7F4EF] p-4 text-navy-900">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">{active.subtitle}</p>
            <h3 className="mt-1 font-serif text-2xl">{active.title}</h3>
            <ScreenBody id={active.id} />
          </div>
        </div>
      </div>
      <figcaption className="sr-only">
        Illustrative FamilyOS screen for {active.label}. Sample names are examples, not a customer record.
      </figcaption>
    </figure>
  );
}

export function ProductSwitcher({
  value,
  onChange,
}: {
  value: ScreenId;
  onChange: (id: ScreenId) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Product areas">
      {screens.map((screen) => {
        const selected = value === screen.id;
        return (
          <button
            key={screen.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(screen.id)}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${selected ? "bg-navy-900 text-white dark:bg-emerald-400 dark:text-navy-950" : "bg-white text-navy-900 ring-1 ring-navy-900/10 dark:bg-white/5 dark:text-white dark:ring-white/15"}`}
          >
            {screen.label}
          </button>
        );
      })}
    </div>
  );
}

export function InteractiveStage() {
  const [value, setValue] = useStateScreen("home");
  return (
    <div className="space-y-4">
      <ProductSwitcher value={value} onChange={setValue} />
      <ProductStage initial={value} />
    </div>
  );
}

function useStateScreen(initial: ScreenId) {
  return useState<ScreenId>(initial);
}

function ScreenBody({ id }: { id: ScreenId }) {
  if (id === "family") {
    return (
      <ul className="mt-4 space-y-2">
        {[
          ["Anika Mehra", "Owner"],
          ["Rohit Mehra", "Executor"],
          ["Leela Mehra", "Emergency contact"],
          ["Kabir Mehra", "Member"],
        ].map(([name, role]) => (
          <li key={name} className="flex items-center justify-between rounded-2xl bg-white px-3 py-2.5 text-sm shadow-sm">
            <span>{name}</span>
            <span className="text-xs text-navy-700/70">{role}</span>
          </li>
        ))}
      </ul>
    );
  }
  if (id === "vault") {
    return (
      <div className="mt-4 grid grid-cols-2 gap-2">
        {["Banking", "Insurance", "Property", "Medical", "Identity", "Legal"].map((item) => (
          <div key={item} className="rounded-2xl bg-white px-3 py-3 text-sm shadow-sm">
            <p className="font-medium">{item}</p>
            <p className="text-xs text-navy-700/60">Records saved</p>
          </div>
        ))}
      </div>
    );
  }
  if (id === "legacy") {
    return (
      <div className="mt-4 space-y-2">
        <div className="rounded-2xl bg-white p-3 text-sm shadow-sm">
          <p className="font-medium">House and bills</p>
          <p className="text-xs text-navy-700/70">Guide · shared with executor</p>
        </div>
        <div className="rounded-2xl bg-white p-3 text-sm shadow-sm">
          <p className="font-medium">Personal wishes</p>
          <p className="text-xs text-navy-700/70">Release rule saved</p>
        </div>
      </div>
    );
  }
  if (id === "emergency") {
    return (
      <div className="mt-4 space-y-2">
        <div className="rounded-2xl bg-emerald-600 px-3 py-3 text-sm text-white">Call primary contact</div>
        <div className="rounded-2xl bg-white px-3 py-3 text-sm shadow-sm">Ambulance number saved</div>
        <div className="rounded-2xl bg-white px-3 py-3 text-sm shadow-sm">Brief ready · 3 contacts with phones</div>
      </div>
    );
  }
  if (id === "readiness") {
    return (
      <div className="mt-4">
        <p className="font-serif text-5xl text-emerald-700">78%</p>
        <p className="mt-1 text-sm text-navy-700/70">Home and vault, from the records saved today.</p>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-navy-900/10">
          <div className="h-full w-[78%] rounded-full bg-emerald-600" />
        </div>
      </div>
    );
  }
  return (
    <div className="mt-4 grid gap-2 sm:grid-cols-3">
      {[
        ["Family", "4 people"],
        ["Vault", "12 records"],
        ["Emergency", "Ready"],
      ].map(([label, value]) => (
        <div key={label} className="rounded-2xl bg-white p-3 shadow-sm">
          <p className="text-xs text-navy-700/60">{label}</p>
          <p className="mt-1 font-medium">{value}</p>
        </div>
      ))}
      <div className="rounded-2xl bg-white p-3 shadow-sm sm:col-span-3">
        <p className="text-xs text-navy-700/60">Needs attention</p>
        <p className="mt-1 text-sm">Add a nominee on the home insurance policy.</p>
      </div>
    </div>
  );
}
