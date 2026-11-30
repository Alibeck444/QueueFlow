import { useEffect, useState } from "react";
import {
  CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { adminApi } from "../../api/admin";
import type { Organization, Stats } from "../../types";
import { daysAgo } from "../../utils/dates";
import { errorText } from "../../utils/errors";

const PIE_COLORS = ["#2563eb", "#10b981", "#0ea5e9", "#f59e0b", "#8b5cf6", "#ef4444"];

function Card({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-3xl font-bold">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

const fieldClass = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30";

export default function StatsPage() {
  const [dateFrom, setDateFrom] = useState(() => daysAgo(6));
  const [dateTo, setDateTo] = useState(() => daysAgo(0));
  const [organization, setOrganization] = useState("");
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminApi.organizations().then(setOrgs).catch(() => setOrgs([]));
  }, []);

  useEffect(() => {
    if (dateFrom > dateTo) {
      setError("Дата начала позже даты конца.");
      return;
    }
    let active = true;
    setLoading(true);
    adminApi
      .stats({ date_from: dateFrom, date_to: dateTo, organization })
      .then((data) => {
        if (!active) return;
        setStats(data);
        setError("");
      })
      .catch((err) => active && setError(errorText(err)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [dateFrom, dateTo, organization]);

  function preset(days: number) {
    setDateFrom(daysAgo(days));
    setDateTo(daysAgo(0));
  }

  const chartData = stats?.by_day.map((row) => ({
    ...row,
    label: `${row.date.slice(8, 10)}.${row.date.slice(5, 7)}`,
  }));
  const totals = stats?.totals;

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="mb-6 text-2xl font-bold">Статистика</h1>

      <div className="mb-6 flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="mb-1 block text-slate-600">С</span>
          <input type="date" className={fieldClass} value={dateFrom} max={dateTo} onChange={(e) => setDateFrom(e.target.value)} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-slate-600">По</span>
          <input type="date" className={fieldClass} value={dateTo} min={dateFrom} onChange={(e) => setDateTo(e.target.value)} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-slate-600">Организация</span>
          <select className={fieldClass} value={organization} onChange={(e) => setOrganization(e.target.value)}>
            <option value="">Все организации</option>
            {orgs.map((org) => (
              <option key={org.id} value={org.id}>{org.name}</option>
            ))}
          </select>
        </label>
        <div className="flex gap-2">
          <button type="button" className={`${fieldClass} hover:bg-slate-50`} onClick={() => preset(0)}>Сегодня</button>
          <button type="button" className={`${fieldClass} hover:bg-slate-50`} onClick={() => preset(6)}>7 дней</button>
          <button type="button" className={`${fieldClass} hover:bg-slate-50`} onClick={() => preset(29)}>30 дней</button>
        </div>
      </div>

      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-danger">{error}</p>
      )}
      {loading && !stats && !error && <p className="text-slate-500">Загрузка…</p>}

      {stats && totals && (
        <div className={loading ? "opacity-60 transition" : "transition"}>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Card label="Всего талонов" value={String(totals.total)} hint={`В работе: ${totals.in_progress}`} />
            <Card label="Обслужено" value={String(totals.completed)} />
            <Card
              label="Среднее время обслуживания"
              value={totals.avg_service_minutes === null ? "—" : `${String(totals.avg_service_minutes).replace(".", ",")} мин`}
            />
            <Card label="Отменено" value={String(totals.cancelled)} hint={`Пропущено: ${totals.skipped}`} />
          </div>

          {totals.total === 0 ? (
            <p className="mt-8 rounded-2xl bg-white p-8 text-center text-slate-500 shadow-sm ring-1 ring-slate-200">
              За выбранный период талонов нет.
            </p>
          ) : (
            <div className="mt-6 grid gap-4 lg:grid-cols-[2fr_1fr]">
              <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                <h2 className="mb-4 font-semibold">Динамика обслуживания</h2>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Legend />
                      <Line type="linear" dataKey="issued" name="Выдано" stroke="#2563eb" strokeWidth={2} dot={{ r: 3 }} />
                      <Line type="linear" dataKey="completed" name="Обслужено" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} />
                      <Line type="linear" dataKey="cancelled" name="Отменено" stroke="#ef4444" strokeWidth={2} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                <h2 className="mb-4 font-semibold">Распределение по услугам</h2>
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={stats.by_service} dataKey="count" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={2}>
                        {stats.by_service.map((_, index) => (
                          <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="mt-3 space-y-1.5 text-sm">
                  {stats.by_service.map((row, index) => (
                    <li key={row.name} className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2">
                        <span className="h-3 w-3 rounded-sm" style={{ background: PIE_COLORS[index % PIE_COLORS.length] }} />
                        {row.name}
                      </span>
                      <span className="font-semibold">{row.count}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}
        </div>
      )}
    </div>
  );
}