import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Login          from './pages/Login';
import Register       from './pages/Register';
import Dashboard      from './pages/Dashboard';
import PatientsPage   from './pages/PatientsPage';
import SessionsPage   from './pages/SessionsPage';
import AlertsPage     from './pages/AlertsPage';
import SettingsPage   from './pages/SettingsPage';
import PatientProfile from './pages/PatientProfile';
import SessionEditor  from './pages/SessionEditor';

function PrivateRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ color:'#334155', padding:40, fontFamily:'Inter,sans-serif', background:'#050912', minHeight:'100vh' }}>Loading...</div>;
  return user ? children : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/"          element={<Login />} />
          <Route path="/register"  element={<Register />} />
          <Route path="/dashboard" element={<PrivateRoute><Dashboard /></PrivateRoute>} />
          <Route path="/patients"  element={<PrivateRoute><PatientsPage /></PrivateRoute>} />
          <Route path="/sessions"  element={<PrivateRoute><SessionsPage /></PrivateRoute>} />
          <Route path="/alerts"    element={<PrivateRoute><AlertsPage /></PrivateRoute>} />
          <Route path="/settings"  element={<PrivateRoute><SettingsPage /></PrivateRoute>} />
          <Route path="/reports"   element={<PrivateRoute><Dashboard /></PrivateRoute>} />
          <Route path="/rag"       element={<PrivateRoute><Dashboard /></PrivateRoute>} />
          <Route path="/patient/:id"             element={<PrivateRoute><PatientProfile /></PrivateRoute>} />
          <Route path="/patient/:id/new-session" element={<PrivateRoute><SessionEditor /></PrivateRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}