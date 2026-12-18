import { BrowserRouter, Routes, Route, useLocation, Navigate } from "react-router-dom";
import { AnimatePresence } from "framer-motion";

import Welcome from "./pages/Welcome";
import Login from "./pages/Login";
import Dashboard from "./pages/Member_Dashboard";
import ManagerDashboard from "./pages/Manager_Dashboard";
import AdminDashboard from "./pages/Admin_Dashboard";

function AnimatedRoutes() {
  const location = useLocation();
  // Keep Dashboard mounted across /dashboard/:section(/:action) changes to preserve
  // profile animation state and avoid refetching dashboard data on tab navigation.
  const routeKey = location.pathname.startsWith("/dashboard")
    ? "dashboard"
    : location.pathname.startsWith("/manager")
      ? "manager"
      : location.pathname.startsWith("/admin")
        ? "admin"
        : location.pathname;

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={routeKey}>
        <Route path="/" element={<Welcome />} />
        <Route path="/login" element={<Login />} />
        <Route path="/dashboard" element={<Navigate to="/dashboard/home" replace />} />
        <Route path="/dashboard/:section" element={<Dashboard />} />
        <Route path="/dashboard/:section/:action" element={<Dashboard />} />
        <Route path="/manager" element={<Navigate to="/manager/home" replace />} />
        <Route path="/manager/:section" element={<ManagerDashboard />} />
        <Route path="/manager/:section/:action" element={<ManagerDashboard />} />
        <Route path="/admin" element={<Navigate to="/admin/home" replace />} />
        <Route path="/admin/:section" element={<AdminDashboard />} />
        <Route path="/admin/:section/:action" element={<AdminDashboard />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AnimatePresence>
  );
}

function App() {
  return (
    <BrowserRouter basename="/shimu-hostel">
      <AnimatedRoutes />
    </BrowserRouter>
  );
}

export default App;
