import type { Metadata } from "next";
import "./globals.css";
import { ExpensesProvider } from "@/components/ExpensesProvider";
import { ToastProvider } from "@/components/Toasts";
import { CurrencyProvider } from "@/components/CurrencyProvider";
import { CloudProvider } from "@/components/cloud/CloudProvider";
import { ExpenseActionsProvider } from "@/components/ExpenseActions";
import { Header } from "@/components/Header";
import { StorageBanner } from "@/components/StorageBanner";
import { RatesBar } from "@/components/RatesBar";
import { AuthProvider } from "@/components/AuthProvider";
import { AuthGate } from "@/components/AuthGate";

export const metadata: Metadata = {
  title: "Expense Tracker",
  description: "Track your spending, see where the money goes, and export it to CSV.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <AuthProvider>
          <CurrencyProvider>
            <ExpensesProvider>
              <ToastProvider>
                <CloudProvider>
                  <ExpenseActionsProvider>
                    <Header />
                    <StorageBanner />
                    <RatesBar />
                    <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
                      <AuthGate>{children}</AuthGate>
                    </main>
                  </ExpenseActionsProvider>
                </CloudProvider>
              </ToastProvider>
            </ExpensesProvider>
          </CurrencyProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
