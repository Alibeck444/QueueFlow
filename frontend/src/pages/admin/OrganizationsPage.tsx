import { useCallback, useEffect, useState, type FormEvent } from "react";
import { adminApi, type OrganizationInput } from "../../api/admin";
import { fieldErrors } from "../../api/client";
import { ActiveBadge } from "../../components/ui/ActiveBadge";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import type { AdminOrganization } from "../../types";
import { errorText } from "../../utils/errors";

interface FormState {
  name: string;
  address: string;
  parent: string;
  is_active: boolean;
}

function OrganizationForm({
  item,
  others,
  onSaved,
  onClose,
}: {
  item: AdminOrganization | null;
  others: AdminOrganization[];
  onSaved: () => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState<FormState>({
    name: item?.name ?? "",
    address: item?.address ?? "",
    parent: item?.parent ? String(item.parent) : "",
    is_active: item?.is_active ?? true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrors({});
    setSubmitting(true);
    const payload: OrganizationInput = {
      name: form.name.trim(),
      address: form.address.trim(),
      parent: form.parent ? Number(form.parent) : null,
      is_active: form.is_active,
    };
    try {
      if (item) await adminApi.updateOrganization(item.id, payload);
      else await adminApi.createOrganization(payload);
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
      <Input label="Название" name="name" value={form.name} error={errors.name} required
        onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <Input label="Адрес" name="address" value={form.address} error={errors.address}
        onChange={(e) => setForm({ ...form, address: e.target.value })} />
      <Select label="Головная организация" name="parent" value={form.parent} error={errors.parent}
        onChange={(e) => setForm({ ...form, parent: e.target.value })}>
        <option value="">Нет (это головная организация)</option>
        {others.filter((o) => o.id !== item?.id).map((o) => (
          <option key={o.id} value={o.id}>{o.name}</option>
        ))}
      </Select>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={form.is_active}
          onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
        Активна (видна посетителям)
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

export default function OrganizationsPage() {
  const [items, setItems] = useState<AdminOrganization[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<AdminOrganization | "new" | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await adminApi.organizations());
      setError("");
    } catch (err) {
      setError(errorText(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleDelete(item: AdminOrganization) {
    if (!window.confirm(`Удалить организацию «${item.name}»?`)) return;
    try {
      await adminApi.deleteOrganization(item.id);
      await load();
    } catch (err) {
      setError(errorText(err));
    }
  }

  function handleSaved() {
    setEditing(null);
    load();
  }

  const parentName = (id: number | null) => items?.find((o) => o.id === id)?.name ?? "—";

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Организации</h1>
        <Button onClick={() => setEditing("new")}>Добавить</Button>
      </div>

      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-danger">{error}</p>}
      {!items && !error && <p className="text-slate-500">Загрузка…</p>}

      {items && (
        <div className="overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
          {items.length === 0 ? (
            <p className="p-5 text-slate-500">Организаций пока нет. Нажмите «Добавить».</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Название</th>
                  <th className="px-4 py-3 font-medium">Адрес</th>
                  <th className="px-4 py-3 font-medium">Головная</th>
                  <th className="px-4 py-3 font-medium">Статус</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-3 font-semibold">{item.name}</td>
                    <td className="px-4 py-3">{item.address || "—"}</td>
                    <td className="px-4 py-3">{parentName(item.parent)}</td>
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
        <Modal title={editing === "new" ? "Новая организация" : "Изменить организацию"} onClose={() => setEditing(null)}>
          <OrganizationForm
            item={editing === "new" ? null : editing}
            others={items ?? []}
            onSaved={handleSaved}
            onClose={() => setEditing(null)}
          />
        </Modal>
      )}
    </div>
  );
}