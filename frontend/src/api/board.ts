import type { BoardData } from "../types";
import { api } from "./client";

export const boardApi = {
  get: (orgId: string) => api<BoardData>(`/board/${encodeURIComponent(orgId)}/`),
};