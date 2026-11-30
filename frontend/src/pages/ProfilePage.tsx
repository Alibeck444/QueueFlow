import { useState, type FormEvent } from "react";
import { authApi } from "../api/auth";
import { fieldErrors } from "../api/client";
import { useAuth } from "../auth/useAuth";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import type { Role } from "../types";
import { errorText } from "../utils/errors";

const ROLE_LABEL: Record<Role, string> = {
  VISITOR: "Посетитель",
  STAFF: "Сотрудник",
  ADMIN: "Администратор",
};

const cardClass = "rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200";

function Notice({ kind, children }: { kind: "ok" | "error"; children: string }) {
  const style = kind === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-danger";
  return (
    <p role={kind === "ok" ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-sm ${style}`}>
      {children}
    </p>
  );
}

function ProfileCard() {
  const { user, updateProfile } = useAuth();
  const [form, setForm] = useState({
    first_name: user?.first_name ?? "",
    last_name: user?.last_name ?? "",
    email: user?.email ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrors({});
    setSaved(false);
    setSubmitting(true);
    try {
      await updateProfile({
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        email: form.email.trim(),
      });
      setSaved(true);
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(Object.keys(fields).length ? fields : { form: errorText(err) });
    } finally {
      setSubmitting(false);
    }
  }

  const formError = errors.form ?? errors.detail ?? errors.non_field_errors;

  return (
    <section className={cardClass}>
      <h2 className="mb-4 text-lg font-semibold">Личные данные</h2>
      <dl className="mb-5 grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-slate-500">Логин</dt>
          <dd className="font-medium">{user?.username}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Роль</dt>
          <dd className="font-medium">{user ? ROLE_LABEL[user.role] : ""}</dd>
        </div>
      </dl>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Имя" name="first_name" autoComplete="given-name" value={form.first_name}
            error={errors.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} />
          <Input label="Фамилия" name="last_name" autoComplete="family-name" value={form.last_name}
            error={errors.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} />
        </div>
        <Input label="Email" name="email" type="email" autoComplete="email" value={form.email}
          error={errors.email} required onChange={(e) => setForm({ ...form, email: e.target.value })} />
        {saved && <Notice kind="ok">Изменения сохранены.</Notice>}
        {formError && <Notice kind="error">{formError}</Notice>}
        <Button type="submit" loading={submitting}>Сохранить</Button>
      </form>
    </section>
  );
}

function PasswordCard() {
  const empty = { old_password: "", new_password: "", new_password_confirm: "" };
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (form.new_password !== form.new_password_confirm) {
      setSaved(false);
      return setErrors({ new_password_confirm: "Пароли не совпадают." });
    }
    setErrors({});
    setSaved(false);
    setSubmitting(true);
    try {
      await authApi.changePassword(form);
      setForm(empty);
      setSaved(true);
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(Object.keys(fields).length ? fields : { form: errorText(err) });
    } finally {
      setSubmitting(false);
    }
  }

  const formError = errors.form ?? errors.detail ?? errors.non_field_errors;

  return (
    <section className={cardClass}>
      <h2 className="mb-4 text-lg font-semibold">Смена пароля</h2>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Input label="Текущий пароль" name="old_password" type="password" autoComplete="current-password"
          value={form.old_password} error={errors.old_password} required
          onChange={(e) => setForm({ ...form, old_password: e.target.value })} />
        <Input label="Новый пароль" name="new_password" type="password" autoComplete="new-password"
          value={form.new_password} error={errors.new_password} required
          onChange={(e) => setForm({ ...form, new_password: e.target.value })} />
        <Input label="Подтвердите новый пароль" name="new_password_confirm" type="password"
          autoComplete="new-password" value={form.new_password_confirm}
          error={errors.new_password_confirm} required
          onChange={(e) => setForm({ ...form, new_password_confirm: e.target.value })} />
        {saved && <Notice kind="ok">Пароль изменён.</Notice>}
        {formError && <Notice kind="error">{formError}</Notice>}
        <Button type="submit" loading={submitting}>Изменить пароль</Button>
      </form>
    </section>
  );
}

export default function ProfilePage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Профиль</h1>
      <ProfileCard />
      <PasswordCard />
    </div>
  );
}