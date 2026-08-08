import { useAuth } from '../context/AuthContext';
import SupervisorDashboard from './SupervisorDashboard';
import CounselorDashboard  from './CounselorDashboard';

export default function Dashboard() {
  const { user } = useAuth();
  if (user?.role === 'supervisor' || user?.role === 'admin') {
    return <SupervisorDashboard />;
  }
  return <CounselorDashboard />;
}