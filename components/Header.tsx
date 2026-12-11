"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useExpenseActions } from "./ExpenseActions";
import { CurrencySelect } from "./CurrencySelect";
import logo from "@/app/icon.png";
import { useAuth } from "./AuthProvider";
import { AuthMenu } from "./AuthMenu";

const LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/expenses", label: "Expenses" },
  { href: "/cloud", label: "Cloud" },
];

export function Header() {
  const pathname = usePathname();
  const { openAdd } = useExpenseActions();
  // Adding needs a place to save: this browser, or the cloud once signed in.
  const { status } = useAuth();
  const canAdd = status === "local" || status === "signedIn";

  return (
    <header className="sticky top-0 z-30 border-b border-line/60 bg-canvas/80 backdrop-blur">
      {/* On a phone the links drop to their own row (order-3) so nothing is cut off. */}
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:gap-x-8">
        <Link href="/" aria-label="Expense Tracker" className="order-1 flex items-center gap-2 font-semibold text-ink">
          {/* Michael's panda logo, shown unchanged on a dark backing. A plain img keeps the static export simple. */}
          <span className="flex h-9 items-center rounded-lg bg-black px-1 ring-1 ring-line/60" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo.src} width={logo.width} height={logo.height} alt="" className="h-7 w-auto" />
          </span>
          <span className="hidden sm:inline">Expense Tracker</span>
        </Link>
        <nav aria-label="Main" className="order-3 flex w-full gap-1 sm:order-2 sm:w-auto">
          {LINKS.map((l) => {
            const active = pathname === l.href;
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                  active ? "bg-accent/10 text-accent" : "text-soft hover:bg-elevated"
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
        <div className="order-2 ml-auto flex items-center gap-2 sm:order-3">
          <CurrencySelect />
          {canAdd && (
            <button
              type="button"
              data-testid="add-expense"
              onClick={openAdd}
              className="whitespace-nowrap rounded-lg bg-gradient-to-r from-accent-strong to-violet-strong px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:from-accent-deep hover:to-violet-strong"
            >
              <span className="sm:hidden">+ Add</span>
              <span className="hidden sm:inline">+ Add expense</span>
            </button>
          )}
          <AuthMenu />
        </div>
      </div>
    </header>
  );
}
