"use client";

import { useState } from "react";
import { DESTINATIONS } from "@/lib/cloud/catalog";
import type { DestinationId } from "@/lib/cloud/types";

export type Tone = "green" | "amber" | "red" | "slate" | "indigo";

const TONES: Record<Tone, { pill: string; dot: string }> = {
  green: { pill: "bg-ok/10 text-ok ring-ok/40", dot: "bg-ok" },
  amber: { pill: "bg-warn/10 text-warn-soft ring-warn/40", dot: "bg-warn" },
  red: { pill: "bg-danger/10 text-danger ring-danger/40", dot: "bg-danger" },
  slate: { pill: "bg-elevated text-soft ring-line/60", dot: "bg-muted" },
  indigo: { pill: "bg-accent/10 text-accent ring-accent/40", dot: "bg-accent" },
};

export function StatusPill({
  tone,
  children,
  pulse = false,
}: {
  tone: Tone;
  children: React.ReactNode;
  pulse?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TONES[tone].pill}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${TONES[tone].dot} ${pulse ? "animate-pulse" : ""}`}
        aria-hidden="true"
      />
      {children}
    </span>
  );
}

export function ServiceBadge({ destination, size = "md" }: { destination: DestinationId; size?: "sm" | "md" | "lg" }) {
  const info = DESTINATIONS[destination];
  const box = size === "lg" ? "h-11 w-11 text-lg" : size === "sm" ? "h-7 w-7 text-xs" : "h-9 w-9 text-sm";
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-xl font-bold ${box} ${info.badge}`}
      aria-hidden="true"
    >
      {info.initial}
    </span>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ${
        checked ? "bg-accent-strong" : "bg-glass"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-surface shadow transition-transform ${checked ? "translate-x-5" : "translate-x-0.5"}`}
      />
    </button>
  );
}

export const fieldClass =
  "block w-full rounded-lg border border-line bg-sunken px-3 py-2 text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent";
export const labelClass = "mb-1 block text-xs font-medium text-soft";
export const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-accent-strong to-violet-strong px-4 py-2 text-sm font-semibold text-white shadow-sm hover:from-accent-deep disabled:cursor-not-allowed disabled:opacity-50";
export const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium text-soft hover:bg-sunken disabled:cursor-not-allowed disabled:opacity-50";

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** Copies text and shows "Copied" for a moment. Falls back to a text prompt when the clipboard is blocked. */
export function CopyButton({
  text,
  label = "Copy",
  className = secondaryButton,
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    window.setTimeout(() => setState("idle"), 2000);
  }
  return (
    <button type="button" onClick={() => void copy()} className={className}>
      {state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : label}
    </button>
  );
}
