import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, Briefcase, Building2, CalendarClock, ClipboardCheck, Clock, FileText,
  ListChecks, MessageCircle, Monitor, ShieldCheck, Ticket, Zap, type LucideIcon,
} from "lucide-react";
import { publicApi, type Overview } from "../api/public";
import { useAuth } from "../auth/useAuth";
import { buttonStyles } from "../components/ui/buttonStyles";
import { homeFor } from "../utils/roles";

const FEATURES: { icon: LucideIcon; text: string }[] = [
  { icon: Zap, text: "Без очередей и толп" },
  { icon: Clock, text: "Онлайн-статус в реальном времени" },
  { icon: ShieldCheck, text: "Удобный личный кабинет" },
  { icon: Monitor, text: "Электронное табло в зале" },
];

const STEPS = [
  { title: "Выберите услугу", text: "Укажите организацию и нужную услугу прямо с телефона или компьютера." },
  { title: "Получите талон", text: "Номер талона и место в очереди появятся сразу, без похода к терминалу." },
  { title: "Следите за статусом", text: "Вас вызовут в личном кабинете и на табло в зале ожидания." },
];

interface ServiceStyle {
  icon: LucideIcon;
  tone: string;
  description: string;
}

function serviceStyle(name: string): ServiceStyle {
  const n = name.toLowerCase();
  if (n.includes("справ")) {
    return { icon: FileText, tone: "bg-blue-100 text-primary", description: "Краткие сведения и документы" };
  }
  if (n.includes("регистр") || n.includes("прием") || n.includes("приём")) {
    return { icon: ClipboardCheck, tone: "bg-violet-100 text-violet-600", description: "Приём и обработка заявлений" };
  }
  if (n.includes("консульт")) {
    return { icon: MessageCircle, tone: "bg-emerald-100 text-emerald-600", description: "Получите ответы на вопросы" };
  }
  return { icon: Briefcase, tone: "bg-rose-100 text-rose-500", description: "Получите электронный талон" };
}

export default function HomePage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState<Overview | null>(null);

  useEffect(() => {
    let active = true;
    publicApi
      .overview()
      .then((data) => active && setOverview(data))
      .catch(() => {
        // Без цифр страница остаётся рабочей: показываем прочерки.
      });
    return () => {
      active = false;
    };
  }, []);

  const stats: { icon: LucideIcon; value: string; label: string }[] = [
    { icon: ListChecks, value: overview ? String(overview.services_count) : "—", label: "Доступных услуг" },
    { icon: Building2, value: overview ? String(overview.windows_count) : "—", label: "Окон обслуживания" },
    {
      icon: Clock,
      value: overview?.avg_wait_minutes != null ? `~ ${overview.avg_wait_minutes} мин` : "—",
      label: "Среднее время ожидания",
    },
    { icon: CalendarClock, value: "24/7", label: "Получение талона онлайн" },
  ];

  const cta = user ? homeFor(user.role) : "/tickets/new";

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-8">
            <Link to="/">
              <img src="/logo.png" alt="QueueFlow" className="h-9" />
            </Link>
            <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
              <Link to="/" className="border-b-2 border-primary py-1 text-primary">Главная</Link>
              <a href="#services" className="py-1 hover:text-primary">Услуги</a>
              <a href="#about" className="py-1 hover:text-primary">О системе</a>
            </nav>
          </div>
          <div className="flex items-center gap-2">
            {user ? (
              <Link to={homeFor(user.role)} className={buttonStyles("primary")}>Перейти в кабинет</Link>
            ) : (
              <>
                <Link to="/login" className={buttonStyles("secondary", "border-slate-300 text-slate-800")}>Войти</Link>
                <Link to="/register" className={buttonStyles("primary")}>Зарегистрироваться</Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden bg-gradient-to-b from-blue-50/70 to-white">
          <div className="relative z-10 mx-auto max-w-7xl px-4 py-12 lg:py-20">
            <div className="lg:max-w-[48%]">
              <span className="inline-flex items-center gap-2 rounded-full bg-blue-100/70 px-3 py-1.5 text-xs font-medium text-primary">
                <Zap size={14} aria-hidden="true" />
                Современная система управления очередью
              </span>
              <h1 className="mt-5 text-4xl font-bold leading-[1.1] tracking-tight text-slate-900 md:text-5xl">
                Электронная очередь{" "}
                <span className="bg-gradient-to-r from-primary to-violet-500 bg-clip-text text-transparent">
                  для вашего удобства
                </span>
              </h1>
              <p className="mt-5 max-w-md text-lg text-slate-600">
                Быстрое получение талона, отслеживание статуса и комфортное обслуживание в государственных и
                коммерческих учреждениях.
              </p>
              <ul className="mt-8 grid gap-4 sm:grid-cols-2">
                {FEATURES.map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-center gap-3 text-sm text-slate-700">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-100 text-primary">
                      <Icon size={18} aria-hidden="true" />
                    </span>
                    {text}
                  </li>
                ))}
              </ul>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to={cta} className={buttonStyles("primary", "gap-2 px-6 py-3 shadow-lg shadow-primary/25")}>
                  <Ticket size={18} aria-hidden="true" />
                  {user ? "Перейти в кабинет" : "Получить талон"}
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
                <a href="#about" className={buttonStyles("secondary", "px-6 py-3")}>Узнать больше</a>
              </div>
            </div>
          </div>
          <img
            src="/hero.png"
            alt="Зал ожидания с электронным табло QueueFlow"
            className="mx-4 mb-10 block w-[calc(100%-2rem)] rounded-2xl lg:absolute lg:inset-y-0 lg:right-0 lg:m-0 lg:h-full lg:w-[58%] lg:max-w-none lg:rounded-none lg:object-cover lg:object-right lg:[mask-image:linear-gradient(to_right,transparent,black_40%)]"
          />
        </section>

        <section className="mx-auto max-w-7xl px-4 py-8">
          <ul className="grid gap-6 rounded-2xl border border-blue-100 bg-blue-50/60 p-6 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-blue-100">
            {stats.map(({ icon: Icon, value, label }) => (
              <li key={label} className="flex items-center gap-4 lg:px-6">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-primary shadow-sm">
                  <Icon size={22} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-2xl font-bold text-slate-900">{value}</p>
                  <p className="text-sm text-slate-600">{label}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section id="services" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-10">
          <h2 className="text-center text-2xl font-bold">Наши основные услуги</h2>
          <p className="mt-1 text-center text-slate-600">Выберите нужную услугу и получите электронный талон</p>
          {overview && overview.service_names.length === 0 ? (
            <p className="mt-6 text-center text-slate-500">Услуги пока не добавлены.</p>
          ) : (
            <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {(overview?.service_names ?? []).map((name) => {
                const { icon: Icon, tone, description } = serviceStyle(name);
                return (
                  <li key={name}>
                    <Link
                      to={cta}
                      className="group flex h-full flex-col justify-between gap-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
                    >
                      <div className="flex items-start gap-4">
                        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${tone}`}>
                          <Icon size={22} aria-hidden="true" />
                        </span>
                        <div>
                          <p className="font-semibold text-slate-900">{name}</p>
                          <p className="mt-1 text-sm text-slate-500">{description}</p>
                        </div>
                      </div>
                      <ArrowRight
                        size={18}
                        aria-hidden="true"
                        className="self-end text-slate-400 transition group-hover:translate-x-1 group-hover:text-primary"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section id="about" className="scroll-mt-20 bg-gradient-to-b from-white to-blue-50/70 px-4 py-14">
          <div className="mx-auto max-w-5xl">
            <h2 className="text-center text-2xl font-bold">Как это работает</h2>
            <ol className="mt-8 grid gap-6 md:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.title} className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200">
                  <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">
                    {index + 1}
                  </span>
                  <h3 className="mt-4 font-semibold">{step.title}</h3>
                  <p className="mt-2 text-sm text-slate-600">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>

      <footer className="bg-blue-50/70 px-4 pb-8">
        <div className="mx-auto flex max-w-3xl items-center gap-4 text-sm text-slate-500">
          <span className="h-px flex-1 bg-slate-300" />
          QueueFlow — ваш комфорт в приоритете
          <span className="h-px flex-1 bg-slate-300" />
        </div>
      </footer>
    </div>
  );
}