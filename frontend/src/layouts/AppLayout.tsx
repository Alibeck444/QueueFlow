import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import type { Role } from "../types";

const NAV: Record<Role, { to: string; label: string }[]> = {
  VISITOR: [
    { to: "/tickets/new", label: "Получить талон" },
    { to: "/my-tickets", label: "Мои талоны" },
    { to: "/profile", label: "Профиль" },
  ],
  STAFF: [
    { to: "/staff", label: "Очередь" },
    { to: "/profile", label: "Профиль" },
  ],
  ADMIN: [
    { to: "/admin", label: "Статистика" },
    { to: "/admin/events", label: "Журнал" },
    { to: "/admin/organizations", label: "Организации" },
    { to: "/admin/services", label: "Услуги" },
    { to: "/admin/windows", label: "Окна" },
    { to: "/admin/users", label: "Сотрудники" },
    { to: "/profile", label: "Профиль" },
  ],
};

const ROLE_LABEL: Record<Role, string> = {
  VISITOR: "Посетитель",
  STAFF: "Сотрудник",
  ADMIN: "Администратор",
};

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  const links = NAV[user.role];

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white">
        <div className="flex items-center justify-between px-4 py-3 md:px-6">
          <Link to="/">
            <img src="/logo.png" alt="QueueFlow" className="h-8" />
          </Link>
          <div className="flex items-center gap-3">
            <div className="text-right text-sm leading-tight">
              <div className="font-medium">{user.first_name || user.username}</div>
              <div className="text-xs text-slate-500">{ROLE_LABEL[user.role]}</div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
            >
              Выйти
            </button>
          </div>
        </div>
      </header>

      <div className="md:flex">
        <aside className="hidden w-56 shrink-0 border-r border-slate-200 bg-white p-3 md:block md:min-h-[calc(100vh-57px)]">
          <nav className="space-y-1">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end
                className={({ isActive }) =>
                  `block rounded-lg px-3 py-2 text-sm font-medium ${
                    isActive ? "bg-blue-50 text-primary" : "text-slate-600 hover:bg-slate-50"
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
        </aside>
        <main className="min-w-0 flex-1 p-4 pb-24 md:p-8">
          <Outlet />
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-10 flex overflow-x-auto border-t border-slate-200 bg-white md:hidden">
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end
            className={({ isActive }) =>
              `flex-1 whitespace-nowrap px-3 py-3 text-center text-sm font-medium ${
                isActive ? "text-primary" : "text-slate-500"
              }`
            }
          >
            {link.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}