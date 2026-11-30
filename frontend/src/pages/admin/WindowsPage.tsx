import { useCallback, useEffect, useState, type FormEvent } from "react";
import { adminApi, type WindowInput } from "../../api/admin";
import { fieldErrors } from "../../api/client";
import { ActiveBadge } from "../../components/ui/ActiveBadge";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import type { AdminOrganization, AdminService, AdminUser, AdminWindow } from "../../types";
import { errorText } from "../../utils/errors";

interface FormState {
  organization: string;
  number: string;
  staff: string;
  services: number[];
  is_active: boolean;
}

function WindowForm({
  item,
  orgs,
  services,
  staffUsers,
  defaultOrg,
  onSaved,
  onClose,
}: {
  item: AdminWindow | null;
  orgs: AdminOrganization[];
  services: AdminService[];
  staffUsers: AdminUser[];
  defaultOrg: string;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState<FormState>({
    organization: item ? String(item.organization) : defaultOrg,
    number: item ? String(item.number) : "",
    staff: item?.staff ? String(item.staff) : "",
    services: item?.services ?? [],
    is_active: item?.is_active ?? true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const orgServices = services.filter((s) => String(s.organization) === form.organization);
  const availableStaff = staffUsers.filter((u) => u.is_active || u.id === item?.staff);

  function toggleService(id: number) {
    setForm((prev) => ({
      ...prev,
      services: prev.services.includes(id) ? prev.services.filter((x) => x !== id) : [...prev.services, id],
    }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const number = Number(form.number);
    if (!form.organization) return setErrors({ organization: "Выберите организацию." });
    if (!Number.isInteger(number) || number < 1) return setErrors({ number: "Укажите номер окна, целое число от 1." });
    setErrors({});
    setSubmitting(true);
    const payload: WindowInput = {
      organization: Number(form.organization),
      number,
      staff: form.staff ? Number(form.staff) : null,
      services: form.services,
      is_active: form.is_active,
    };
    try {
      if (item) await adminApi.updateWindow(item.id, payload);
      else await adminApi.createWindow(payload);
      onSaved();
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(Object.keys(fields).length ? fields : { form: errorText(err) });
    } finally {
      setSubmitting(false);
    }
  }

  const formError = errors.form ?? errors.detail ?? errors.non_field_errors;

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <Select label="Организация" name="organization" value={form.organization} error={errors.organization}
        disabled={Boolean(item)}
        onChange={(e) => setForm({ ...form, organization: e.target.value, services: [] })}>
        <option value="">Выберите…</option>
        {orgs.map((o) => (
          <option key={o.id} value={o.id}>{o.name}</option>
        ))}
      </Select>
      <Input label="Номер окна" name="number" type="number" min={1} value={form.number}
        error={errors.number} required onChange={(e) => setForm({ ...form, number: e.target.value })} />
      <Select label="Сотрудник" name="staff" value={form.staff} error={errors.staff}
        onChange={(e) => setForm({ ...form, staff: e.target.value })}>
        <option value="">Не назначен</option>
        {availableStaff.map((u) => (
          <option key={u.id} value={u.id}>
            {u.first_name ? `${u.first_name} (${u.username})` : u.username}
          </option>
        ))}
      </Select>

      <fieldset>
        <legend className="mb-1 text-sm font-medium text-slate-700">Услуги окна</legend>
        {!form.organization && <p className="text-sm text-slate-500">Сначала выберите организацию.</p>}
        {form.organization && orgServices.length === 0 && (
          <p className="text-sm text-slate-500">У этой организации пока нет услуг.</p>
        )}
        <div className="space-y-2">
          {orgServices.map((service) => (
            <label key={service.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.services.includes(service.id)}
                onChange={() => toggleService(service.id)} />
              {service.name} <span className="font-mono text-xs text-slate-500">({service.prefix})</span>
            </label>
          ))}
        </div>
        {errors.services && <p role="alert" className="mt-1 text-xs text-danger">{errors.services}</p>}
      </fieldset>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={form.is_active}
          onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
        Окно работает
      </label>
      {formError && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-danger">{formError}</p>
      )}
      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="secondary" onClick={onClose}>Отмена</Button>
        <Button type="submit" loading={submitting}>Сохранить</Button>
      </div>
    </form>
  );
}

export default function WindowsPage() {
  const [windows, setWindows] = useState<AdminWindow[] | null>(null);
  const [orgs, setOrgs] = useState<AdminOrganization[]>([]);
  const [services, setServices] = useState<AdminService[]>([]);
  const [staffUsers, setStaffUsers] = useState<AdminUser[]>([]);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<AdminWindow | "new" | null>(null);

  const load = useCallback(async () => {
    try {
      const [w, o, s, u] = await Promise.all([
        adminApi.windows(),
        adminApi.organizations(),
        adminApi.services(),
        adminApi.users("STAFF"),
      ]);
      setWindows(w);
      setOrgs(o);
      setServices(s);
      setStaffUsers(u);
      setError("");
    } catch (err) {
      setError(errorText(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleDelete(item: AdminWindow) {
    if (!window.confirm(`Удалить окно №${item.number}? Талоны останутся в истории.`)) return;
    try {
      await adminApi.deleteWindow(item.id);
      await load();
    } catch (err) {
      setError(errorText(err));
    }
  }

  function handleSaved() {
    setEditing(null);
    load();
  }

  const orgName = (id: number) => orgs.find((o) => o.id === id)?.name ?? "—";
  const serviceNames = (ids: number[]) =>
    ids.map((id) => services.find((s) => s.id === id)?.name).filter(Boolean).join(", ") || "—";
  const staffName = (id: number | null) => {
    const user = staffUsers.find((u) => u.id === id);
    return user ? user.first_name || user.username : "Не назначен";
  };
  const visible = windows?.filter((w) => !filter || String(w.organization) === filter);

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Окна обслуживания</h1>
        <div className="flex items-center gap-3">
          <select aria-label="Фильтр по организации" value={filter} onChange={(e) => setFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="">Все организации</option>
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
          <Button disabled={orgs.length === 0} onClick={() => setEditing("new")}>Добавить</Button>
        </div>
      </div>

      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-danger">{error}</p>}
      {!windows && !error && <p className="text-slate-500">Загрузка…</p>}

      {visible && (
        <div className="overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
          {visible.length === 0 ? (
            <p className="p-5 text-slate-500">Окон пока нет.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Окно</th>
                  <th className="px-4 py-3 font-medium">Организация</th>
                  <th className="px-4 py-3 font-medium">Сотрудник</th>
                  <th className="px-4 py-3 font-medium">Услуги</th>
                  <th className="px-4 py-3 font-medium">Статус</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {visible.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-3 font-semibold">№{item.number}</td>
                    <td className="px-4 py-3">{orgName(item.organization)}</td>
                    <td className="px-4 py-3">{staffName(item.staff)}</td>
                    <td className="px-4 py-3">{serviceNames(item.services)}</td>
                    <td className="px-4 py-3"><ActiveBadge active={item.is_active} labels={["Работает", "Отключено"]} /></td>
                    <td className="space-x-3 px-4 py-3 text-right whitespace-nowrap">
                      <button type="button" className="text-primary hover:underline" onClick={() => setEditing(item)}>Изменить</button>
                      <button type="button" className="text-danger hover:underline" onClick={() => handleDelete(item)}>Удалить</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {editing && (
        <Modal title={editing === "new" ? "Новое окно" : `Окно №${editing.number}`} onClose={() => setEditing(null)}>
          <WindowForm
            item={editing === "new" ? null : editing}
            orgs={orgs}
            services={services}
            staffUsers={staffUsers}
            defaultOrg={filter || (orgs.length === 1 ? String(orgs[0].id) : "")}
            onSaved={handleSaved}
            onClose={() => setEditing(null)}
          />
        </Modal>
      )}
    </div>
  );
}