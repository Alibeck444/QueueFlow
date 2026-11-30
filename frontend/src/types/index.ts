export type Role = "VISITOR" | "STAFF" | "ADMIN";

export interface User {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: Role;
}

export interface RegisterData {
  username: string;
  first_name: string;
  email: string;
  password: string;
  password_confirm: string;
}

export interface Organization {
  id: number;
  name: string;
  address: string;
  parent: number | null;
}

export interface Service {
  id: number;
  organization: number;
  name: string;
  prefix: string;
  avg_duration_minutes: number;
}

export type TicketStatus = "WAITING" | "CALLED" | "SERVING" | "COMPLETED" | "CANCELLED" | "SKIPPED";

export interface Ticket {
  id: number;
  code: string;
  number: number;
  date: string;
  status: TicketStatus;
  status_display: string;
  service: { id: number; name: string; prefix: string };
  visitor_name: string;
  window_number: number | null;
  queue: { people_ahead: number | null; estimated_wait_minutes: number | null };
  created_at: string;
  called_at: string | null;
  started_at: string | null;
  finished_at: string | null;
}

export interface StaffState {
  window: { id: number; number: number; organization: string };
  current: Ticket | null;
  waiting: Ticket[];
  skipped: Ticket[];
  history: Ticket[];
}

export interface BoardRow {
  code: string;
  service: string;
  window_number: number | null;
}

export interface BoardData {
  organization: string;
  now: BoardRow[];
  waiting: BoardRow[];
  updated_at: string;
}

export interface Stats {
  range: { from: string; to: string };
  totals: {
    total: number;
    completed: number;
    cancelled: number;
    skipped: number;
    in_progress: number;
    avg_service_minutes: number | null;
  };
  by_day: { date: string; issued: number; completed: number; cancelled: number }[];
  by_service: { name: string; count: number }[];
}

export interface EventItem {
  id: number;
  ticket_code: string;
  service: string;
  event_type: string;
  event_display: string;
  actor_name: string | null;
  created_at: string;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface AdminOrganization {
  id: number;
  name: string;
  address: string;
  parent: number | null;
  is_active: boolean;
  created_at: string;
}

export interface AdminService {
  id: number;
  organization: number;
  name: string;
  prefix: string;
  avg_duration_minutes: number;
  is_active: boolean;
}

export interface AdminWindow {
  id: number;
  organization: number;
  number: number;
  staff: number | null;
  services: number[];
  is_active: boolean;
}

export interface AdminUser {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: Role;
  is_active: boolean;
  date_joined: string;
}

export interface ProfileData {
  first_name: string;
  last_name: string;
  email: string;
}

export interface PasswordChangeData {
  old_password: string;
  new_password: string;
  new_password_confirm: string;
}