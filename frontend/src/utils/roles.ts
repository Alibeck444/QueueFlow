import type { Role } from "../types";

/** Главная страница роли после входа. */
export function homeFor(role: Role): string {
  switch (role) {
    case "STAFF":
      return "/staff";
    case "ADMIN":
      return "/admin";
    default:
      return "/my-tickets";
  }
}