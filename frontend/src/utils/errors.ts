import { ApiError } from "../api/client";

export function errorText(err: unknown): string {
  return err instanceof ApiError ? err.message : "Нет связи с сервером. Проверьте соединение.";
}