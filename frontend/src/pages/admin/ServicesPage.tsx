import { useCallback, useEffect, useState, type FormEvent } from "react";
import { adminApi, type ServiceInput } from "../../api/admin";
import { fieldErrors } from "../../api/client";
import { ActiveBadge } from "../../components/ui/ActiveBadge";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import type { AdminOrganization, AdminService } from "../../types";
import { errorText } from "../../utils/errors";

interface FormState {
  organization: string;
  name: string;
  prefix: string;
  duration: string;
  is_active: boolean;
}

function ServiceForm({
  item,
  orgs,
  defaultOrg,
  onSaved,
  onClose,
}: {
  item: AdminService | null;
  orgs: AdminOrganization[];
  defaultOrg: string;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState<FormState>({
    organization: item ? String(item.organization) : defaultOrg,
    name: item?.name ?? "",
    prefix: item?.prefix ?? "",
    duration: item ? String(item.avg_duration_minutes) : "10",
    is_active: item?.is_active ?? true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const minutes = Number(form.duration);
    if (!form.organization) return setErrors({ organization: "Выберите организацию." });
    if (!Number.isInteger(minutes) || minutes < 1) {
      return setErrors({ avg_duration_minutes: "Укажите целое число минут от 1." });
    }
    setErrors({});
    setSubmitting(true);
    const payload: ServiceInput = {
      organization: Number(form.organization),
      name: form.name.trim(),
      prefix: form.prefix.trim().toUpperCase(),
      avg_duration_minutes: minutes,
      is_active: form.is_active,
    };
    try {
      if (item) await adminApi.updateService(item.id, payload);
      else await adminApi.createService(payload);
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
        disabled={Boolean(item)} onChange={(e) => setForm({ ...form, organization: e.target.value })}>
        <option value="">Выберите…</option>
        {orgs.map((o) => (
          <option key={o.id} value={o.id}>{o.name}</option>
        ))}
      </Select>
      <Input label="Название услуги" name="name" value={form.name} error={errors.name} required
        onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <div className="grid grid-cols-2 gap-4">
        <Input label="Префикс талона (1–3 буквы)" name="prefix" maxLength={3} value={form.prefix}
          error={errors.prefix} required onChange={(e) => setForm({ ...form, prefix: e.target.value })} />
        <Input label="Длительность, мин" name="duration" type="number" min={1} value={form.duration}
          error={errors.avg_duration_minutes} required onChange={(e) => setForm({ ...form, duration: e.target.value })} />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={form.is_active}
          onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
        Активна (посетители могут взять талон)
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

export default function ServicesPage() {
  const [orgs, setOrgs] = useState<AdminOrganization[]>([]);
  const [filter, setFilter] = useState("");
  const [items, setItems] = useState<AdminService[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<AdminService | "new" | null>(null);

  useEffect(() => {
    adminApi.organizations().then(setOrgs).catch((err) => setError(errorText(err)));
  }, []);

  const load = useCallback(async () => {
    try {
      setItems(await adminApi.services(filter));
      setError("");
    } catch (err) {
      setError(errorText(err));
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleDelete(item: AdminService) {
    if (!window.confirm(`Удалить услугу «${item.name}»?`)) return;
    try {
      await adminApi.deleteService(item.id);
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

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Услуги</h1>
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

      {orgs.length === 0 && !error && (
        <p className="mb-4 rounded-lg bg-blue-50 px-3 py-2 text-sm text-primary">
          Сначала создайте организацию: услуга принадлежит организации.
        </p>
      )}
      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-danger">{error}</p>}
      {!items && !error && <p className="text-slate-500">Загрузка…</p>}

      {items && (
        <div className="overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
          {items.length === 0 ? (
            <p className="p-5 text-slate-500">Услуг пока нет.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Услуга</th>
                  <th className="px-4 py-3 font-medium">Организация</th>
                  <th className="px-4 py-3 font-medium">Префикс</th>
                  <th className="px-4 py-3 font-medium">Время</th>
                  <th className="px-4 py-3 font-medium">Статус</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-3 font-semibold">{item.name}</td>
                    <td className="px-4 py-3">{orgName(item.organization)}</td>
                    <td className="px-4 py-3 font-mono">{item.prefix}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{item.avg_duration_minutes} мин</td>
                    <td className="px-4 py-3"><ActiveBadge active={item.is_active} /></td>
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
        <Modal title={editing === "new" ? "Новая услуга" : "Изменить услугу"} onClose={() => setEditing(null)}>
          <ServiceForm
            item={editing === "new" ? null : editing}
            orgs={orgs}
            defaultOrg={filter || (orgs.length === 1 ? String(orgs[0].id) : "")}
            onSaved={handleSaved}
            onClose={() => setEditing(null)}
          />
        </Modal>
      )}
    </div>
  );
}