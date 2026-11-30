import type {
  AdminOrganization, AdminService, AdminUser, AdminWindow, EventItem, Paginated, Role, Stats,
} from "../types";
import { api } from "./client";

export interface StatsQuery {
  date_from: string;
  date_to: string;
  organization?: string;
}

export interface OrganizationInput {
  name: string;
  address: string;
  parent: number | null;
  is_active: boolean;
}

export interface ServiceInput {
  organization: number;
  name: string;
  prefix: string;
  avg_duration_minutes: number;
  is_active: boolean;
}

export interface WindowInput {
  organization: number;
  number: number;
  staff: number | null;
  services: number[];
  is_active: boolean;
}

export interface UserInput {
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: Role;
  is_active: boolean;
  password?: string;
}

export const adminApi = {
  stats: (query: StatsQuery) => {
    const params = new URLSearchParams({ date_from: query.date_from, date_to: query.date_to });
    if (query.organization) params.set("organization", query.organization);
    return api<Stats>(`/admin/stats/?${params}`);
  },

  events: (page: number, eventType: string) => {
    const params = new URLSearchParams({ page: String(page) });
    if (eventType) params.set("event_type", eventType);
    return api<Paginated<EventItem>>(`/admin/events/?${params}`);
  },

  organizations: () => api<AdminOrganization[]>("/admin/organizations/"),
  createOrganization: (data: OrganizationInput) =>
    api<AdminOrganization>("/admin/organizations/", { method: "POST", body: data }),
  updateOrganization: (id: number, data: OrganizationInput) =>
    api<AdminOrganization>(`/admin/organizations/${id}/`, { method: "PATCH", body: data }),
  deleteOrganization: (id: number) => api<void>(`/admin/organizations/${id}/`, { method: "DELETE" }),

  services: (organization = "") =>
    api<AdminService[]>(`/admin/services/${organization ? `?organization=${organization}` : ""}`),
  createService: (data: ServiceInput) => api<AdminService>("/admin/services/", { method: "POST", body: data }),
  updateService: (id: number, data: ServiceInput) =>
    api<AdminService>(`/admin/services/${id}/`, { method: "PATCH", body: data }),
  deleteService: (id: number) => api<void>(`/admin/services/${id}/`, { method: "DELETE" }),

  windows: () => api<AdminWindow[]>("/admin/windows/"),
  createWindow: (data: WindowInput) => api<AdminWindow>("/admin/windows/", { method: "POST", body: data }),
  updateWindow: (id: number, data: WindowInput) =>
    api<AdminWindow>(`/admin/windows/${id}/`, { method: "PATCH", body: data }),
  deleteWindow: (id: number) => api<void>(`/admin/windows/${id}/`, { method: "DELETE" }),

  users: (role = "") => api<AdminUser[]>(`/admin/users/${role ? `?role=${role}` : ""}`),
  createUser: (data: UserInput) => api<AdminUser>("/admin/users/", { method: "POST", body: data }),
  updateUser: (id: number, data: UserInput) =>
    api<AdminUser>(`/admin/users/${id}/`, { method: "PATCH", body: data }),
};