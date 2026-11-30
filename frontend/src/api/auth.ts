import type { PasswordChangeData, ProfileData, RegisterData, User } from "../types";
import { api } from "./client";

export const authApi = {
  csrf: () => api<{ detail: string }>("/auth/csrf/"),
  me: () => api<User>("/auth/me/"),
  login: (identifier: string, password: string) =>
    api<User>("/auth/login/", { method: "POST", body: { identifier, password } }),
  register: (data: RegisterData) => api<User>("/auth/register/", { method: "POST", body: data }),
  logout: () => api<void>("/auth/logout/", { method: "POST" }),
  updateProfile: (data: ProfileData) => api<User>("/auth/me/", { method: "PATCH", body: data }),
  changePassword: (data: PasswordChangeData) =>
    api<void>("/auth/password/", { method: "POST", body: data }),
  wsToken: () => api<{ token: string }>("/auth/ws-token/", { method: "POST" }),
};