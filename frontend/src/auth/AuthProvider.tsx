import { useEffect, useState, type ReactNode } from "react";
import { authApi } from "../api/auth";
import type { ProfileData, RegisterData, User } from "../types";
import { AuthContext } from "./context";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await authApi.csrf(); // получаем cookie csrftoken
        const me = await authApi.me();
        if (active) setUser(me);
      } catch {
        // не вошли: это нормально
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function login(identifier: string, password: string) {
    const loggedIn = await authApi.login(identifier, password);
    setUser(loggedIn);
    return loggedIn;
  }

  async function register(data: RegisterData) {
    const created = await authApi.register(data);
    setUser(created);
    return created;
  }

  async function logout() {
    await authApi.logout();
    setUser(null);
  }

  async function updateProfile(data: ProfileData) {
    const updated = await authApi.updateProfile(data);
    setUser(updated);
    return updated;
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );
}