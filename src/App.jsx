import { BrowserRouter, Routes, Route, Link, Navigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import MatchNotifier from "./components/MatchNotifier";

import Home from "./pages/Home";
import Tasks from "./pages/Tasks";
import AddTask from "./pages/AddTask";
import Profile from "./pages/Profile";
import Social from "./pages/Social";
import Courses from "./pages/Courses";
import Chat from "./pages/Chat";
import TaskChat from "./pages/TaskChat";
import Signup from "./pages/Signup";
import Login from "./pages/Login";
import MapPage from "./pages/Map";
import TaskDetails from "./pages/TaskDetails";
import Auth from "./pages/Auth";
import PublicProfile from "./pages/PublicProfile";
import Privacy from "./pages/legal/Privacy";
import Terms from "./pages/legal/Terms";
import Footer from "./components/Footer";
import VerifyPhone from "./pages/VerifyPhone";
import { useT } from "./i18n";

export default function App() {
  return (
    <BrowserRouter>
      <Navbar />
      <MatchNotifier />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/tasks" element={<Tasks />} />
        <Route path="/add-task" element={<ProtectedRoute><AddTask /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
        <Route path="/social" element={<Social />} />
        <Route path="/courses" element={<Courses />} />
        <Route path="/chat" element={<ProtectedRoute><Chat /></ProtectedRoute>} />
        <Route path="/chat/task/:taskId" element={<ProtectedRoute><TaskChat /></ProtectedRoute>} />
        <Route path="/chat/task/:taskId/user/:otherUserId" element={<ProtectedRoute><TaskChat /></ProtectedRoute>} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/login" element={<Login />} />
        <Route path="/map" element={<MapPage />} />
        <Route path="/task/:id" element={<TaskDetails />} />
        <Route path="/task/:id/edit" element={<ProtectedRoute><AddTask /></ProtectedRoute>} />
        <Route path="/profile/:userId" element={<PublicProfile />} />
        <Route path="/auth" element={<Auth />} />
        <Route path="/verify-phone" element={<ProtectedRoute><VerifyPhone /></ProtectedRoute>} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/helper-setup" element={<Navigate to="/profile" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Footer />
    </BrowserRouter>
  );
}

function NotFound() {
  const t = useT();
  return (
    <div style={{ maxWidth: 600, margin: "3rem auto", padding: "0 16px", textAlign: "center" }}>
      <h2>{t("notFound.title")}</h2>
      <p>{t("notFound.text")}</p>
      <Link to="/">{t("notFound.home")}</Link>
    </div>
  );
}
