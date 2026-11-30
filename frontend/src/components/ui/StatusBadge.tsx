import type { TicketStatus } from "../../types";

const styles: Record<TicketStatus, string> = {
  WAITING: "bg-blue-50 text-primary",
  CALLED: "bg-amber-50 text-amber-700",
  SERVING: "bg-emerald-50 text-emerald-700",
  COMPLETED: "bg-emerald-50 text-emerald-700",
  CANCELLED: "bg-red-50 text-danger",
  SKIPPED: "bg-slate-100 text-slate-600",
};

export function StatusBadge({ status, label }: { status: TicketStatus; label: string }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${styles[status]}`}>
      {label}
    </span>
  );
}