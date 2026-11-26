import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import AdminLayout from './layouts/AdminLayout';
import PublicLayout from './layouts/PublicLayout';
import AdminLogin from './pages/admin/AdminLogin';
import LoadingState from './components/LoadingState';
import QrManagement from './pages/admin/QrManagement';
import Settings from './pages/admin/Settings';
import PublicMenu from './pages/PublicMenu';
import NotFound from './pages/NotFound';

const Dashboard = lazy(() => import('./pages/admin/Dashboard'));
const Foods = lazy(() => import('./pages/admin/Foods'));
const Categories = lazy(() => import('./pages/admin/Categories'));

export default function App() {
  return (
    <Suspense fallback={<LoadingState message="Loading DineFlow..." />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/menu" element={<PublicMenu />} />
        </Route>
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<AdminLayout />}>
            <Route path="/admin/dashboard" element={<Dashboard />} />
            <Route path="/admin/foods" element={<Foods />} />
            <Route path="/admin/categories" element={<Categories />} />
            <Route path="/admin/qr" element={<QrManagement />} />
            <Route path="/admin/settings" element={<Settings />} />
          </Route>
        </Route>
        <Route path="/" element={<Navigate to="/menu" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
