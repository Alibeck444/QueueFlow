import type { Ticket } from "../types";
import { api } from "./client";

export const ticketsApi = {
  list: (scope: "active" | "history") => api<Ticket[]>(`/tickets/?scope=${scope}`),
  create: (serviceId: number) => api<Ticket>("/tickets/", { method: "POST", body: { service: serviceId } }),
  cancel: (id: number) => api<Ticket>(`/tickets/${id}/cancel/`, { method: "POST" }),
};