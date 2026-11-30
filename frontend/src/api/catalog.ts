import type { Organization, Service } from "../types";
import { api } from "./client";

export const catalogApi = {
  organizations: () => api<Organization[]>("/organizations/"),
  services: (organizationId: number) => api<Service[]>(`/services/?organization=${organizationId}`),
};