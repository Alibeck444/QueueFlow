import { api } from "./client";

export interface Overview {
  services_count: number;
  windows_count: number;
  avg_wait_minutes: number | null;
  service_names: string[];
}

export const publicApi = {
  overview: () => api<Overview>("/public/overview/"),
};