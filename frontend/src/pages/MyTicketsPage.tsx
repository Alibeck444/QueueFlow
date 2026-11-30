import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ticketsApi } from "../api/tickets";
import { StatusBadge } from "../components/ui/StatusBadge";
import { buttonStyles } from "../components/ui/buttonStyles";
import { useLiveUpdates } from "../hooks/useLiveUpdates";
import type { Ticket } from "../types";
import { errorText } from "../utils/errors";
import { formatDateTime } from "../utils/format";

const POLL_MS = 5000;
const SLOW_POLL_MS = 30000;

function QueuePanel({ ticket }: { ticket: Ticket }) {
  const box = "flex flex-col items-center justify-center rounded-2xl bg-blue-50 p-5 text-center";
  if (ticket.status === "CALLED") {
    return (
      <div className={`${box} bg-amber-50`}>
        <p className="text-sm text-amber-700">Вас вызвали</p>
        {ticket.window_number ? (
          <>
            <p className="mt-1 text-3xl font-bold">Окно №{ticket.window_number}</p>
            <p className="mt-1 text-sm text-slate-600">Подойдите, пожалуйста</p>
          </>
        ) : (
          <p className="mt-1 text-2xl font-bold">Подойдите к окну</p>
        )}
      </div>
    );
  }
  if (ticket.status === "SERVING") {
    return (
      <div className={`${box} bg-emerald-50`}>
        <p className="text-sm text-emerald-700">Идёт обслуживание</p>
        {ticket.window_number && <p className="mt-1 text-3xl font-bold">Окно №{ticket.window_number}</p>}
      </div>
    );
  }
  const ahead = ticket.queue.people_ahead ?? 0;
  return (
    <div className={box}>
      <p className="text-sm text-slate-600">Ваше место в очереди</p>
      {ahead === 0 ? (
        <p className="my-2 text-3xl font-bold text-primary">Вы следующий</p>
      ) : (
        <>
          <p className="my-1 text-5xl font-bold text-primary">{ahead}</p>
          <p className="text-sm text-slate-600">человек впереди</p>
          <p className="mt-3 text-sm text-slate-600">
            Ожидание: <b>~ {ticket.queue.estimated_wait_minutes ?? 0} мин</b>
          </p>
        </>
      )}
    </div>
  );
}

function ActiveTicketCard({
  ticket,
  busy,
  onCancel,
}: {
  ticket: Ticket;
  busy: boolean;
  onCancel: (ticket: Ticket) => void;
}) {
  const canCancel = ticket.status === "WAITING" || ticket.status === "CALLED";
  return (
    <article className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-xl font-bold">Талон №{ticket.code}</h3>
          <StatusBadge status={ticket.status} label={ticket.status_display} />
        </div>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">Услуга</dt>
            <dd className="font-medium">{ticket.service.name}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">Окно</dt>
            <dd className="font-medium">{ticket.window_number ? `№${ticket.window_number}` : "Пока не назначено"}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">Создан</dt>
            <dd className="font-medium">{formatDateTime(ticket.created_at)}</dd>
          </div>
        </dl>
        {canCancel && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onCancel(ticket)}
            className="mt-5 rounded-lg border border-danger px-4 py-2 text-sm font-semibold text-danger hover:bg-red-50 disabled:opacity-60"
          >
            Отменить талон
          </button>
        )}
      </div>
      <QueuePanel ticket={ticket} />
    </article>
  );
}

export default function MyTicketsPage() {
  const [tab, setTab] = useState<"active" | "history">("active");
  const [active, setActive] = useState<Ticket[] | null>(null);
  const [history, setHistory] = useState<Ticket[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [a, h] = await Promise.all([ticketsApi.list("active"), ticketsApi.list("history")]);
      setActive(a);
      setHistory(h);
      setError("");
    } catch (err) {
      setError(errorText(err));
    }
  }, []);

  const live = useLiveUpdates("/ws/updates/", load, { auth: true });

  useEffect(() => {
    load();
    const timer = setInterval(load, live ? SLOW_POLL_MS : POLL_MS);
    return () => clearInterval(timer);
  }, [load, live]);

  async function handleCancel(ticket: Ticket) {
    if (!window.confirm(`Отменить талон ${ticket.code}?`)) return;
    setBusy(true);
    try {
      await ticketsApi.cancel(ticket.id);
      await load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const tabClass = (name: "active" | "history") =>
    `border-b-2 px-4 py-2 text-sm font-medium ${
      tab === name ? "border-primary text-primary" : "border-transparent text-slate-500 hover:text-slate-800"
    }`;

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-4 text-2xl font-bold">Мои талоны</h1>
      <div className="mb-6 flex border-b border-slate-200" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "active"} className={tabClass("active")} onClick={() => setTab("active")}>
          Активные
        </button>
        <button type="button" role="tab" aria-selected={tab === "history"} className={tabClass("history")} onClick={() => setTab("history")}>
          История
        </button>
      </div>

      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      {tab === "active" && (
        <div className="space-y-4">
          {active === null && !error && <p className="text-slate-500">Загрузка…</p>}
          {active?.length === 0 && (
            <div className="rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200">
              <p className="text-slate-600">У вас нет активных талонов.</p>
              <Link to="/tickets/new" className={buttonStyles("primary", "mt-4")}>
                Получить талон
              </Link>
            </div>
          )}
          {active?.map((ticket) => (
            <ActiveTicketCard key={ticket.id} ticket={ticket} busy={busy} onCancel={handleCancel} />
          ))}
        </div>
      )}

      {tab === "history" && (
        <div className="overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
          {history === null && !error && <p className="p-5 text-slate-500">Загрузка…</p>}
          {history?.length === 0 && <p className="p-5 text-slate-500">История пока пуста.</p>}
          {history && history.length > 0 && (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Номер</th>
                  <th className="px-4 py-3 font-medium">Услуга</th>
                  <th className="px-4 py-3 font-medium">Дата</th>
                  <th className="px-4 py-3 font-medium">Статус</th>
                </tr>
              </thead>
              <tbody>
                {history.map((ticket) => (
                  <tr key={ticket.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-3 font-semibold">{ticket.code}</td>
                    <td className="px-4 py-3">{ticket.service.name}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(ticket.created_at)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={ticket.status} label={ticket.status_display} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}