import type { Category } from "./types";

/** Class names are written out in full so Tailwind can find them. */
export const CATEGORY_STYLES: Record<Category, { hex: string; badge: string; bar: string }> = {
  Food: { hex: "#f59e0b", badge: "bg-amber-400/15 text-amber-200", bar: "bg-amber-500" },
  Transportation: { hex: "#0ea5e9", badge: "bg-sky-400/15 text-sky-200", bar: "bg-sky-500" },
  Entertainment: { hex: "#a855f7", badge: "bg-purple-400/15 text-purple-200", bar: "bg-purple-500" },
  Shopping: { hex: "#ec4899", badge: "bg-pink-400/15 text-pink-200", bar: "bg-pink-500" },
  Bills: { hex: "#ef4444", badge: "bg-red-400/15 text-red-200", bar: "bg-red-500" },
  Other: { hex: "#94a3b8", badge: "bg-slate-400/15 text-slate-200", bar: "bg-slate-400" },
};
