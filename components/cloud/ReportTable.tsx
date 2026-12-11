import type { Report } from "@/lib/cloud/templates";

interface ReportTableProps {
  columns: Report["columns"];
  rows: Report["rows"];
  footer: Report["footer"];
  /** Show only the first rows (a preview). */
  limit?: number;
  caption?: string;
}

const isNumeric = (text: string) => /^-?\d+(\.\d+)?$/.test(text);

/** A report as a table. Used for the preview in the export flow and on the shared-link page. */
export function ReportTable({ columns, rows, footer, limit, caption }: ReportTableProps) {
  const shown = limit ? rows.slice(0, limit) : rows;
  const hidden = rows.length - shown.length;
  // A column is right-aligned when every cell in it is a number.
  const numeric = columns.map((_, i) => rows.length > 0 && rows.every((r) => isNumeric(r[i]) || r[i] === ""));

  return (
    <div>
      <div className="overflow-x-auto rounded-xl border border-line/60">
        <table className="w-full text-left text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="bg-sunken text-xs text-soft">
            <tr>
              {columns.map((c, i) => (
                <th
                  key={c}
                  scope="col"
                  className={`whitespace-nowrap px-3 py-2 font-medium ${numeric[i] ? "text-right" : ""}`}
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line/40">
            {shown.map((row, r) => {
              const isSubtotal = row.some((cell) => cell.startsWith("Subtotal "));
              return (
                <tr key={r} className={isSubtotal ? "bg-sunken font-medium" : ""}>
                  {row.map((cell, i) => (
                    <td
                      key={i}
                      dir="auto"
                      className={`max-w-[14rem] truncate px-3 py-2 text-ink ${numeric[i] ? "text-right tabular-nums" : ""}`}
                      title={cell}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
          {footer && !hidden && (
            <tfoot>
              <tr className="border-t border-line bg-sunken font-semibold">
                {footer.map((cell, i) => (
                  <td key={i} className={`px-3 py-2 text-ink ${numeric[i] ? "text-right tabular-nums" : ""}`}>
                    {cell}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {hidden > 0 && (
        <p className="mt-1.5 text-xs text-muted">
          + {hidden} more row{hidden === 1 ? "" : "s"} not shown here. The full report includes them
          {footer ? " and a totals row" : ""}.
        </p>
      )}
    </div>
  );
}
