import { useEffect, useState } from "react";
import { adminApi } from "../../api/admin";
import type { EventItem, Paginated } from "../../types";
import { errorText } from "../../utils/errors";
import { formatDateTime } from "../../utils/format";

const TYPES: [string, string][] = [
  ["", "Все события"],
  ["CREATED", "Создан"],
  ["CALLED", "Вызван"],
  ["STARTED", "Начато обслуживание"],
  ["COMPLETED", "Завершён"],
  ["CANCELLED", "Отменён"],
  ["SKIPPED", "Пропущен"],
];
const PAGE_SIZE = 50;

export default function EventsPage() {
  const [eventType, setEventType] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paginated<EventItem> | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    adminApi
      .events(page, eventType)
      .then((result) => {
        if (!active) return;
        setData(result);
        setError("");
      })
      .catch((err) => active && setError(errorText(err)));
    return () => {
      active = false;
    };
  }, [page, eventType, reload]);

  const totalPages = data ? Math.max(1, Math.ceil(data.count / PAGE_SIZE)) : 1;
  const buttonClass =
    "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-6 text-2xl font-bold">Журнал событий</h1>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <select
          aria-label="Тип события"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          value={eventType}
          onChange={(e) => {
            setEventType(e.target.value);
            setPage(1);
          }}
        >
          {TYPES.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <button type="button" className={buttonClass} onClick={() => setReload((n) => n + 1)}>
          Обновить
        </button>
      </div>

      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-danger">{error}</p>}
      {!data && !error && <p className="text-slate-500">Загрузка…</p>}

      {data && (
        <div className="overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
          {data.results.length === 0 ? (
            <p className="p-5 text-slate-500">Событий пока нет.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Время</th>
                  <th className="px-4 py-3 font-medium">Талон</th>
                  <th className="px-4 py-3 font-medium">Услуга</th>
                  <th className="px-4 py-3 font-medium">Событие</th>
                  <th className="px-4 py-3 font-medium">Кто выполнил</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(item.created_at)}</td>
                    <td className="px-4 py-3 font-semibold">{item.ticket_code}</td>
                    <td className="px-4 py-3">{item.service}</td>
                    <td className="px-4 py-3">{item.event_display}</td>
                    <td className="px-4 py-3">{item.actor_name ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {data && data.count > PAGE_SIZE && (
        <div className="mt-4 flex items-center justify-between">
          <button type="button" className={buttonClass} disabled={!data.previous} onClick={() => setPage((p) => p - 1)}>
            Назад
          </button>
          <span className="text-sm text-slate-600">Страница {page} из {totalPages}</span>
          <button type="button" className={buttonClass} disabled={!data.next} onClick={() => setPage((p) => p + 1)}>
            Вперёд
          </button>
        </div>
      )}
    </div>
  );
}