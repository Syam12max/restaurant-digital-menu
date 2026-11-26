import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import LoadingState from './LoadingState';

export default function ProtectedRoute() {
  const { isAuthenticated, ready, restoreError } = useAuth();
  const location = useLocation();
  if (!ready) return <LoadingState message="Checking administrator session..." />;
  if (restoreError) {
    return <Navigate to="/admin/login" replace state={{ from: location, sessionError: restoreError }} />;
  }
  return isAuthenticated ? <Outlet /> : <Navigate to="/admin/login" replace state={{ from: location }} />;
}
