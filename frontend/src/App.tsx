import { Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "./auth/ProtectedRoute";
import AppLayout from "./layouts/AppLayout";
import BoardPage from "./pages/BoardPage";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import MyTicketsPage from "./pages/MyTicketsPage";
import NewTicketPage from "./pages/NewTicketPage";
import ProfilePage from "./pages/ProfilePage";
import RegisterPage from "./pages/RegisterPage";
import StaffPage from "./pages/StaffPage";
import EventsPage from "./pages/admin/EventsPage";
import OrganizationsPage from "./pages/admin/OrganizationsPage";
import ServicesPage from "./pages/admin/ServicesPage";
import StatsPage from "./pages/admin/StatsPage";
import UsersPage from "./pages/admin/UsersPage";
import WindowsPage from "./pages/admin/WindowsPage";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/board/:orgId" element={<BoardPage />} />

      {/* Посетитель */}
      <Route
        element={
          <ProtectedRoute roles={["VISITOR"]}>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/tickets/new" element={<NewTicketPage />} />
        <Route path="/my-tickets" element={<MyTicketsPage />} />
      </Route>

      {/* Сотрудник */}
      <Route
        element={
          <ProtectedRoute roles={["STAFF"]}>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/staff" element={<StaffPage />} />
      </Route>

      {/* Администратор */}
      <Route
        element={
          <ProtectedRoute roles={["ADMIN"]}>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/admin" element={<StatsPage />} />
        <Route path="/admin/events" element={<EventsPage />} />
        <Route path="/admin/organizations" element={<OrganizationsPage />} />
        <Route path="/admin/services" element={<ServicesPage />} />
        <Route path="/admin/windows" element={<WindowsPage />} />
        <Route path="/admin/users" element={<UsersPage />} />
      </Route>

      {/* Профиль: любая роль, отдельная группа */}
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/profile" element={<ProfilePage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}