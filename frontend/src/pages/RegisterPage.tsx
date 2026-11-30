import { useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { fieldErrors } from "../api/client";
import { useAuth } from "../auth/useAuth";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { AuthLayout } from "../layouts/AuthLayout";
import type { RegisterData } from "../types";
import { homeFor } from "../utils/roles";

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState<RegisterData>({
    username: "",
    first_name: "",
    email: "",
    password: "",
    password_confirm: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  function update(field: keyof RegisterData) {
    return (event: ChangeEvent<HTMLInputElement>) =>
      setForm((prev) => ({ ...prev, [field]: event.target.value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (form.password !== form.password_confirm) {
      setErrors({ password_confirm: "Пароли не совпадают." });
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const user = await register(form);
      navigate(homeFor(user.role), { replace: true });
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(
        Object.keys(fields).length
          ? fields
          : { form: "Не удалось зарегистрироваться. Проверьте соединение." },
      );
    } finally {
      setSubmitting(false);
    }
  }

  const formError = errors.form ?? errors.detail ?? errors.non_field_errors;

  return (
    <AuthLayout
      title="Регистрация"
      footer={
        <>
          Уже есть аккаунт?{" "}
          <Link to="/login" className="font-medium text-primary hover:underline">
            Войти
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Input label="Логин" name="username" autoComplete="username"
          value={form.username} onChange={update("username")} error={errors.username} required />
        <Input label="Имя" name="first_name" autoComplete="given-name"
          value={form.first_name} onChange={update("first_name")} error={errors.first_name} />
        <Input label="Email" name="email" type="email" autoComplete="email"
          value={form.email} onChange={update("email")} error={errors.email} required />
        <Input label="Пароль" name="password" type="password" autoComplete="new-password"
          value={form.password} onChange={update("password")} error={errors.password} required />
        <Input label="Подтвердите пароль" name="password_confirm" type="password" autoComplete="new-password"
          value={form.password_confirm} onChange={update("password_confirm")} error={errors.password_confirm} required />
        {formError && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-danger">
            {formError}
          </p>
        )}
        <Button type="submit" loading={submitting} className="w-full">
          Зарегистрироваться
        </Button>
      </form>
    </AuthLayout>
  );
}