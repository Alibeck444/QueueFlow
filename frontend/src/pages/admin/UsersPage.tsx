import { useCallback, useEffect, useState, type FormEvent } from "react";
import { adminApi, type UserInput } from "../../api/admin";
import { fieldErrors } from "../../api/client";
import { useAuth } from "../../auth/useAuth";
import { ActiveBadge } from "../../components/ui/ActiveBadge";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import type { AdminUser, Role } from "../../types";
import { errorText } from "../../utils/errors";

const ROLE_LABEL: Record<Role, string> = {
  VISITOR: "Посетитель",
  STAFF: "Сотрудник",
  ADMIN: "Администратор",
};

interface FormState {
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  role: Role;
  password: string;
  is_active: boolean;
}

function UserForm({
  item,
  isSelf,
  onSaved,
  onClose,
}: {
  item: AdminUser | null;
  isSelf: boolean;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState<FormState>({
    username: item?.username ?? "",
    first_name: item?.first_name ?? "",
    last_name: item?.last_name ?? "",
    email: item?.email ?? "",
    role: item?.role ?? "STAFF",
    password: "",
    is_active: item?.is_active ?? true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!item && !form.password) return setErrors({ password: "Укажите пароль." });
    setErrors({});
    setSubmitting(true);
    const payload: UserInput = {
      username: form.username.trim(),
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      email: form.email.trim(),
      role: form.role,
      is_active: form.is_active,
    };
    if (form.password) payload.password = form.password;
    try {
      if (item) await adminApi.updateUser(item.id, payload);
      else await adminApi.createUser(payload);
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
      <Input label="Логин" name="username" value={form.username} error={errors.username} required
        autoComplete="off" onChange={(e) => setForm({ ...form, username: e.target.value })} />
      <div className="grid grid-cols-2 gap-4">
        <Input label="Имя" name="first_name" value={form.first_name} error={errors.first_name}
          onChange={(e) => setForm({ ...form, first_name: e.target.value })} />
        <Input label="Фамилия" name="last_name" value={form.last_name} error={errors.last_name}
          onChange={(e) => setForm({ ...form, last_name: e.target.value })} />
      </div>
      <Input label="Email" name="email" type="email" value={form.email} error={errors.email} required
        onChange={(e) => setForm({ ...form, email: e.target.value })} />
      <Select label="Роль" name="role" value={form.role} error={errors.role} disabled={isSelf}
        onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
        <option value="VISITOR">Посетитель</option>
        <option value="STAFF">Сотрудник</option>
        <option value="ADMIN">Администратор</option>
      </Select>
      <Input label={item ? "Новый пароль (пусто: не менять)" : "Пароль"} name="password" type="password"
        autoComplete="new-password" value={form.password} error={errors.password}
        onChange={(e) => setForm({ ...form, password: e.target.value })} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={form.is_active} disabled={isSelf}
          onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
        Аккаунт активен (может входить в систему)
      </label>
      {isSelf && (
        <p className="text-xs text-slate-500">Свою роль и активность менять нельзя, чтобы не потерять доступ.</p>
      )}
      {errors.is_active && <p role="alert" className="text-xs text-danger">{errors.is_active}</p>}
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

export default function UsersPage() {
  const { user: me } = useAuth();
  const [roleFilter, setRoleFilter] = useState("");
  const [items, setItems] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<AdminUser | "new" | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await adminApi.users(roleFilter));
      setError("");
    } catch (err) {
      setError(errorText(err));
    }
  }, [roleFilter]);

  useEffect(() => {
    load();
  }, [load]);

  function handleSaved() {
    setEditing(null);
    load();
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Сотрудники и пользователи</h1>
        <div className="flex items-center gap-3">
          <select aria-label="Фильтр по роли" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="">Все роли</option>
            <option value="STAFF">Сотрудники</option>
            <option value="VISITOR">Посетители</option>
            <option value="ADMIN">Администраторы</option>
          </select>
          <Button onClick={() => setEditing("new")}>Добавить</Button>
        </div>
      </div>

      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-danger">{error}</p>}
      {!items && !error && <p className="text-slate-500">Загрузка…</p>}

      {items && (
        <div className="overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
          {items.length === 0 ? (
            <p className="p-5 text-slate-500">Пользователей нет.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Логин</th>
                  <th className="px-4 py-3 font-medium">Имя</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">Роль</th>
                  <th className="px-4 py-3 font-medium">Статус</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-3 font-semibold">{item.username}</td>
                    <td className="px-4 py-3">{[item.first_name, item.last_name].filter(Boolean).join(" ") || "—"}</td>
                    <td className="px-4 py-3">{item.email}</td>
                    <td className="px-4 py-3">{ROLE_LABEL[item.role]}</td>
                    <td className="px-4 py-3">
                      <ActiveBadge active={item.is_active} labels={["Активен", "Заблокирован"]} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button type="button" className="text-primary hover:underline" onClick={() => setEditing(item)}>
                        Изменить
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {editing && (
        <Modal title={editing === "new" ? "Новый пользователь" : `Пользователь ${editing.username}`} onClose={() => setEditing(null)}>
          <UserForm
            item={editing === "new" ? null : editing}
            isSelf={editing !== "new" && editing.id === me?.id}
            onSaved={handleSaved}
            onClose={() => setEditing(null)}
          />
        </Modal>
      )}
    </div>
  );
}