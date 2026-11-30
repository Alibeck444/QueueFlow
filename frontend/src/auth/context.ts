import { createContext } from "react";
import type { ProfileData, RegisterData, User } from "../types";

export interface AuthState {
  user: User | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<User>;
  register: (data: RegisterData) => Promise<User>;
  logout: () => Promise<void>;
  updateProfile: (data: ProfileData) => Promise<User>;
}

export const AuthContext = createContext<AuthState | null>(null);