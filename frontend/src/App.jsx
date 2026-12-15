import { Navigate, Route, Routes } from "react-router-dom";
import Login from "./pages/Login";
import ClientDashboard from "./pages/ClientDashboard";
import ProjectManagerDashboard from "./pages/ProjectManagerDashboard";
import DeveloperDashboard from "./pages/DeveloperDashboard";
const DASHBOARD_PATH = { client: "/client/dashboard", manager: "/manager/dashboard", developer: "/developer/dashboard" };

// Only lets a logged-in user with the right role open a dashboard
const RequireRole = ({ role, children }) => {
  const token = localStorage.getItem("token");
  const current = localStorage.getItem("role");
  if (!token) return <Navigate to="/login" replace />;
  if (current !== role) return <Navigate to={DASHBOARD_PATH[current] || "/login"} replace />;
  return children;
};

// Logged-in users who open /login go straight to their dashboard
const GuestOnly = ({ children }) => {
  const token = localStorage.getItem("token");
  const role = localStorage.getItem("role");
  if (token && DASHBOARD_PATH[role]) return <Navigate to={DASHBOARD_PATH[role]} replace />;
  return children;
};

const App = () => {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
      <Route path="/register" element={<GuestOnly><Login mode="register" /></GuestOnly>} />

      <Route path="/client/dashboard" element={<RequireRole role="client"><ClientDashboard /></RequireRole>} />
      <Route path="/manager/dashboard" element={<RequireRole role="manager"><ProjectManagerDashboard /></RequireRole>} />
      <Route path="/developer/dashboard" element={<RequireRole role="developer"><DeveloperDashboard /></RequireRole>} />

      {/* Any unknown address goes back to the login page */}
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
};

export default App;