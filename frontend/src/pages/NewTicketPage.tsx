import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { catalogApi } from "../api/catalog";
import { ticketsApi } from "../api/tickets";
import { Button } from "../components/ui/Button";
import { buttonStyles } from "../components/ui/buttonStyles";
import { Stepper } from "../components/ui/Stepper";
import type { Organization, Service, Ticket } from "../types";
import { errorText } from "../utils/errors";

const STEPS = ["Организация", "Услуга", "Подтверждение", "Готово"];

const cardClass =
  "w-full rounded-xl border bg-white p-4 text-left transition hover:border-primary hover:shadow-sm " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export default function NewTicketPage() {
  const [step, setStep] = useState(0);
  const [orgs, setOrgs] = useState<Organization[] | null>(null);
  const [org, setOrg] = useState<Organization | null>(null);
  const [services, setServices] = useState<Service[] | null>(null);
  const [service, setService] = useState<Service | null>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    catalogApi
      .organizations()
      .then((data) => active && setOrgs(data))
      .catch((err) => active && setError(errorText(err)));
    return () => {
      active = false;
    };
  }, []);

  async function chooseOrg(selected: Organization) {
    setOrg(selected);
    setService(null);
    setServices(null);
    setError("");
    setStep(1);
    try {
      setServices(await catalogApi.services(selected.id));
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function confirm() {
    if (!service) return;
    setError("");
    setSubmitting(true);
    try {
      setTicket(await ticketsApi.create(service.id));
      setStep(3);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-6 text-2xl font-bold">Получение талона</h1>
      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 md:p-8">
        <Stepper steps={STEPS} current={step} />

        {error && (
          <p role="alert" className="mt-6 rounded-lg bg-red-50 px-3 py-2 text-sm text-danger">
            {error}{" "}
            {step === 2 && (
              <Link to="/my-tickets" className="font-medium underline">
                Открыть мои талоны
              </Link>
            )}
          </p>
        )}

        <div className="mt-8">
          {step === 0 && (
            <section>
              <h2 className="mb-3 font-semibold">Выберите организацию</h2>
              {orgs === null && !error && <p className="text-slate-500">Загрузка…</p>}
              {orgs?.length === 0 && <p className="text-slate-500">Пока нет доступных организаций.</p>}
              <ul className="grid gap-3 sm:grid-cols-2">
                {orgs?.map((item) => (
                  <li key={item.id}>
                    <button type="button" className={`${cardClass} border-slate-200`} onClick={() => chooseOrg(item)}>
                      <div className="font-semibold">{item.name}</div>
                      <div className="text-sm text-slate-500">{item.address}</div>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {step === 1 && (
            <section>
              <h2 className="mb-3 font-semibold">Выберите услугу</h2>
              {services === null && !error && <p className="text-slate-500">Загрузка…</p>}
              {services?.length === 0 && (
                <p className="text-slate-500">В этой организации нет доступных услуг.</p>
              )}
              <ul className="grid gap-3 sm:grid-cols-2">
                {services?.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-pressed={service?.id === item.id}
                      className={`${cardClass} ${
                        service?.id === item.id ? "border-primary bg-blue-50" : "border-slate-200"
                      }`}
                      onClick={() => setService(item)}
                    >
                      <div className="font-semibold">{item.name}</div>
                      <div className="text-sm text-slate-500">~ {item.avg_duration_minutes} мин</div>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-6 flex justify-between">
                <Button variant="secondary" onClick={() => setStep(0)}>
                  Назад
                </Button>
                <Button disabled={!service} onClick={() => setStep(2)}>
                  Далее
                </Button>
              </div>
            </section>
          )}

          {step === 2 && org && service && (
            <section>
              <h2 className="mb-3 font-semibold">Проверьте данные</h2>
              <dl className="space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Организация</dt>
                  <dd className="text-right font-medium">{org.name}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Адрес</dt>
                  <dd className="text-right font-medium">{org.address || "—"}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Услуга</dt>
                  <dd className="text-right font-medium">{service.name}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Длительность</dt>
                  <dd className="text-right font-medium">~ {service.avg_duration_minutes} мин</dd>
                </div>
              </dl>
              <div className="mt-6 flex justify-between">
                <Button variant="secondary" onClick={() => setStep(1)}>
                  Назад
                </Button>
                <Button loading={submitting} onClick={confirm}>
                  Получить талон
                </Button>
              </div>
            </section>
          )}

          {step === 3 && ticket && (
            <section className="text-center">
              <p className="text-sm text-slate-500">Ваш талон</p>
              <p className="my-2 text-6xl font-bold tracking-tight text-primary">{ticket.code}</p>
              <p className="font-medium">{ticket.service.name}</p>
              <p className="mt-4 text-slate-600">
                {(ticket.queue.people_ahead ?? 0) === 0 ? (
                  <>Вы первый в очереди.</>
                ) : (
                  <>
                    Перед вами: <b>{ticket.queue.people_ahead}</b> чел. Примерное ожидание:{" "}
                    <b>{ticket.queue.estimated_wait_minutes ?? 0} мин</b>.
                  </>
                )}
              </p>
              <Link to="/my-tickets" className={buttonStyles("primary", "mt-6")}>
                Следить за очередью
              </Link>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}