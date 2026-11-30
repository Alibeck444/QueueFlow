import type { StaffState, Ticket } from "../types";
import { api } from "./client";

export const staffApi = {
  state: () => api<StaffState>("/staff/window/"),
  callNext: () => api<{ ticket: Ticket | null; detail?: string }>("/staff/call-next/", { method: "POST" }),
  act: (id: number, action: "start" | "complete" | "skip" | "recall") =>
    api<Ticket>(`/staff/tickets/${id}/${action}/`, { method: "POST" }),
};