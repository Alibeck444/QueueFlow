import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { boardApi } from "../api/board";
import { useLiveUpdates } from "../hooks/useLiveUpdates";
import type { BoardData } from "../types";

const POLL_MS = 3000;
const SLOW_POLL_MS = 30000;
const dateFormat = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" });
const timeFormat = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" });

export default function BoardPage() {
  const { orgId = "" } = useParams();
  const [data, setData] = useState<BoardData | null>(null);
  const [offline, setOffline] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const load = useCallback(async () => {
    try {
      setData(await boardApi.get(orgId));
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, [orgId]);

  const live = useLiveUpdates(`/ws/board/${encodeURIComponent(orgId)}/`, load);

  useEffect(() => {
    load();
    const timer = setInterval(load, live ? SLOW_POLL_MS : POLL_MS);
    return () => clearInterval(timer);
  }, [load, live]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const main = data?.now[0] ?? null;
  const others = data?.now.slice(1) ?? [];
  const rows = [
    ...others.map((row) => ({ code: row.code, label: `Окно ${row.window_number}` })),
    ...(data?.waiting ?? []).map((row) => ({ code: row.code, label: row.service })),
  ].slice(0, 6);

  return (
    <main className="flex min-h-screen flex-col gap-6 bg-[#08143a] p-6 text-white md:p-10">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="" className="h-9 rounded bg-white px-2 py-1" />
          <span className="text-lg text-blue-200">{data?.organization}</span>
        </div>
        <div className="text-right text-blue-100">
          <div>{dateFormat.format(now)}</div>
          <div className="text-2xl font-semibold tabular-nums">{timeFormat.format(now)}</div>
        </div>
      </header>

      <div className="grid flex-1 gap-6 lg:grid-cols-[3fr_2fr]">
        <section className="flex flex-col items-center justify-center rounded-3xl bg-[#12308f]/70 p-8 text-center ring-1 ring-blue-400/30">
          <p className="text-2xl text-blue-100">Сейчас обслуживается</p>
          {main ? (
            <>
              <p className="my-4 text-[9rem] font-bold leading-none tracking-tight md:text-[12rem]">{main.code}</p>
              <p className="text-4xl font-semibold">Окно №{main.window_number}</p>
              <p className="mt-2 text-2xl text-blue-200">{main.service}</p>
            </>
          ) : (
            <p className="my-16 text-4xl text-blue-200">Ожидаем вызова</p>
          )}
        </section>

        <section className="rounded-3xl bg-[#12308f]/40 p-6 ring-1 ring-blue-400/20">
          <h2 className="mb-4 text-2xl text-blue-100">Следующие талоны</h2>
          {rows.length === 0 && <p className="text-xl text-blue-300">Очередь пуста</p>}
          <ul className="divide-y divide-blue-400/20">
            {rows.map((row) => (
              <li key={row.code} className="flex items-center justify-between py-3 text-3xl">
                <span className="font-semibold">{row.code}</span>
                <span className="text-xl text-blue-200">{row.label}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <footer className="rounded-2xl bg-[#12308f]/50 px-6 py-4 text-center text-xl text-blue-100">
        {offline ? "Нет связи с сервером. Показаны последние данные." : "Добро пожаловать! Пожалуйста, ожидайте вызова."}
      </footer>
    </main>
  );
}