import axios from "axios";

const NODE_API = "http://localhost:5000/api";
const RAG_API  = "http://localhost:8001";

const api = axios.create({ baseURL: NODE_API });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ── Auth ──────────────────────────────────────────────────────────────────
export const login    = (data) => api.post("/auth/login", data);
export const register = (data) => api.post("/auth/register", data);
export const getMe    = ()     => api.get("/auth/me");

// ── Patients ──────────────────────────────────────────────────────────────
export const getPatients   = ()         => api.get("/patients");
export const getPatient    = (id)       => api.get(`/patients/${id}`);
export const createPatient = (data)     => api.post("/patients", data);
export const updatePatient = (id, data) => api.put(`/patients/${id}`, data);

// ── Sessions ──────────────────────────────────────────────────────────────
export const getPatientSessions = (patientId) => api.get(`/sessions/patient/${patientId}`);
export const getSession         = (id)        => api.get(`/sessions/${id}`);
export const createSession      = (data)      => api.post("/sessions", data);

// ── Alerts ────────────────────────────────────────────────────────────────
export const getAlerts      = ()                   => api.get("/alerts");
export const getUnreadCount = ()                   => api.get("/alerts/unread-count");
export const markAlertRead  = (id)                 => api.put(`/alerts/${id}/read`);
export const resolveAlert   = (id, resolutionNote) => api.put(`/alerts/${id}/resolve`, { resolutionNote });

// ── Supervisor ────────────────────────────────────────────────────────────
export const getSupervisorOverview  = ()                       => api.get("/supervisor/overview");
export const getCounselors          = ()                       => api.get("/supervisor/counselors");
export const reassignPatient        = (id, newCounselorId)     => api.put(`/supervisor/patients/${id}/reassign`, { newCounselorId });
export const overrideSeverity       = (id, severity, reason)   => api.put(`/supervisor/patients/${id}/severity`, { severity, reason });
export const togglePatientStatus    = (id)                     => api.put(`/supervisor/patients/${id}/deactivate`);
export const addSupervisorNote      = (sessionId, note)        => api.post(`/supervisor/sessions/${sessionId}/note`, { note });

// ── RAG ───────────────────────────────────────────────────────────────────
export const ragQuery = (patientId, query) =>
  axios.post(`${RAG_API}/rag/query`, {
    patient_id: patientId,
    query,
    auth_token: localStorage.getItem("token"),
  });

// ── Supervisor ─────────────────────────────────────────────────────────────
export const getOrgStats        = ()                         => api.get("/supervisor/stats");
export const getCounselors      = ()                         => api.get("/supervisor/counselors");
export const reassignPatient    = (id, newCounselorId)       => api.put(`/supervisor/patients/${id}/reassign`, { newCounselorId });
export const overrideSeverity   = (id, severity, reason)     => api.put(`/supervisor/patients/${id}/severity`, { severity, reason });
export const togglePatientActive= (id)                       => api.put(`/supervisor/patients/${id}/toggle-active`);

// ── Supervisor ────────────────────────────────────────────────────────────
export const getSupervisorOverview  = ()                       => api.get("/supervisor/overview");
export const reassignPatient        = (id, newCounselorId)     => api.put(`/supervisor/patients/${id}/reassign`, { newCounselorId });
export const overrideSeverity       = (id, severity, reason)   => api.put(`/supervisor/patients/${id}/severity`, { severity, reason });
export const togglePatientActive    = (id)                     => api.put(`/supervisor/patients/${id}/toggle-active`);
export const addSupervisorNote      = (sessionId, note)        => api.post(`/supervisor/sessions/${sessionId}/note`, { note });
export const exportCaseSummary      = (patientId)              => api.get(`/supervisor/export/${patientId}`);