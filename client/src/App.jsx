import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import AuthPage from './pages/AuthPage.jsx';
import ProjectsPage from './pages/ProjectsPage.jsx';
import Workspace from './pages/Workspace.jsx';
import { LiveToasts } from './components/NotificationBell.jsx';

// Неавторизованный пользователь перенаправляется на страницу входа
function Protected({ children }) {
  const { token } = useAuth();
  return token ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <>
      <LiveToasts />
      <Routes>
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/projects" element={<Protected><ProjectsPage /></Protected>} />
        <Route path="/projects/:id" element={<Protected><Workspace /></Protected>} />
        <Route path="*" element={<Navigate to="/projects" replace />} />
      </Routes>
    </>
  );
}
