import { useCallback, useEffect, useState } from "react";
import { staffApi } from "../api/staff";
import { Button } from "../components/ui/Button";
import { StatusBadge } from "../components/ui/StatusBadge";
import { useLiveUpdates } from "../hooks/useLiveUpdates";
import type { StaffState } from "../types";
import { errorText } from "../utils/errors";
import { formatDateTime } from "../utils/format";

const POLL_MS = 4000;
const SLOW_POLL_MS = 30000;

function formatElapsed(fromIso: string, now: number): string {
  const total = Math.max(0, Math.floor((now - new Date(fromIso).getTime()) / 1000));
  const minutes = String(Math.floor(total / 60)).padStart(2, "0");
  const seconds = String(total % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span className="font-mono text-3xl font-semibold tabular-nums">{formatElapsed(since, now)}</span>;
}

export default function StaffPage() {
  const [data, setData] = useState<StaffState | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await staffApi.state());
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

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setNotice("");
    try {
      await task();
      await load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function callNext() {
    const result = await staffApi.callNext();
    if (!result.ticket) setNotice("Очередь пуста: ожидающих талонов нет.");
  }

  const current = data?.current ?? null;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold">Текущая очередь</h1>
        {data && (
          <p className="text-sm text-slate-500">
            Окно №{data.window.number} · {data.window.organization}
          </p>
        )}
      </div>

      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      {notice && <p className="mb-4 rounded-lg bg-blue-50 px-3 py-2 text-sm text-primary">{notice}</p>}
      {!data && !error && <p className="text-slate-500">Загрузка…</p>}

      {data && (
        <>
          <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            {current ? (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <StatusBadge status={current.status} label={current.status_display} />
                  <p className="mt-2 text-5xl font-bold tracking-tight">{current.code}</p>
                  <p className="mt-1 text-slate-600">{current.service.name}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500">
                    {current.status === "SERVING" ? "Время обслуживания" : "Ждём посетителя"}
                  </p>
                  <Elapsed since={current.started_at ?? current.called_at ?? current.created_at} />
                </div>
              </div>
            ) : (
              <p className="text-slate-600">Нет вызванного талона. Нажмите «Вызвать следующего».</p>
            )}

            <div className="mt-5 flex flex-wrap gap-3">
              {!current && (
                <Button loading={busy} onClick={() => run(callNext)}>
                  Вызвать следующего
                </Button>
              )}
              {current?.status === "CALLED" && (
                <>
                  <Button loading={busy} onClick={() => run(async () => void (await staffApi.act(current.id, "start")))}>
                    Начать обслуживание
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => run(async () => void (await staffApi.act(current.id, "skip")))}
                  >
                    Пропустить
                  </Button>
                </>
              )}
              {current?.status === "SERVING" && (
                <>
                  <Button
                    loading={busy}
                    onClick={() =>
                      run(async () => {
                        await staffApi.act(current.id, "complete");
                        await callNext();
                      })
                    }
                  >
                    Завершить и вызвать следующего
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => run(async () => void (await staffApi.act(current.id, "complete")))}
                  >
                    Только завершить
                  </Button>
                </>
              )}
            </div>
          </section>

          <h2 className="mb-3 mt-8 text-lg font-semibold">Ожидают ({data.waiting.length})</h2>
          <div className="overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
            {data.waiting.length === 0 ? (
              <p className="p-5 text-slate-500">Ожидающих нет.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Номер</th>
                    <th className="px-4 py-3 font-medium">Услуга</th>
                    <th className="px-4 py-3 font-medium">Взят</th>
                    <th className="px-4 py-3 font-medium">Статус</th>
                  </tr>
                </thead>
                <tbody>
                  {data.waiting.map((ticket) => (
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

          {data.skipped.length > 0 && (
            <>
              <h2 className="mb-3 mt-8 text-lg font-semibold">Пропущенные ({data.skipped.length})</h2>
              <ul className="divide-y divide-slate-100 rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
                {data.skipped.map((ticket) => (
                  <li key={ticket.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <span>
                      <b>{ticket.code}</b>{" "}
                      <span className="text-sm text-slate-500">· {ticket.service.name}</span>
                    </span>
                    <Button
                      variant="secondary"
                      disabled={busy || current !== null}
                      onClick={() => run(async () => void (await staffApi.act(ticket.id, "recall")))}
                    >
                      Вызвать повторно
                    </Button>
                  </li>
                ))}
              </ul>
              {current && (
                <p className="mt-2 text-xs text-slate-500">Повторный вызов доступен, когда окно свободно.</p>
              )}
            </>
          )}

          <h2 className="mb-3 mt-8 text-lg font-semibold">Обслужено сегодня ({data.history.length})</h2>
          <div className="overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
            {data.history.length === 0 ? (
              <p className="p-5 text-slate-500">Пока никого.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Номер</th>
                    <th className="px-4 py-3 font-medium">Услуга</th>
                    <th className="px-4 py-3 font-medium">Завершён</th>
                  </tr>
                </thead>
                <tbody>
                  {data.history.map((ticket) => (
                    <tr key={ticket.id} className="border-b border-slate-100 last:border-0">
                      <td className="px-4 py-3 font-semibold">{ticket.code}</td>
                      <td className="px-4 py-3">{ticket.service.name}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {ticket.finished_at ? formatDateTime(ticket.finished_at) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}
