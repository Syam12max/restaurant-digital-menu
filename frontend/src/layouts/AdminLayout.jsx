import { Outlet, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import Sidebar from '../components/Sidebar';
import { useAuth } from '../context/useAuth';

export default function AdminLayout() {
  const { admin, logout } = useAuth();
  const navigate = useNavigate();
  const [logoutError, setLogoutError] = useState('');
  async function handleLogout() {
    try {
      await logout();
      navigate('/admin/login', { replace: true });
    } catch (error) {
      setLogoutError(error.response?.data?.message || 'Could not securely end the session. Please retry.');
    }
  }
  return (
    <div className="admin-shell">
      <Sidebar />
      <div className="admin-main">
        <header className="admin-topbar"><span>{admin?.name || 'Administrator'}</span><button className="button button-ghost" type="button" onClick={handleLogout}>Logout</button></header>
        {logoutError && <div className="error-banner logout-error">{logoutError}</div>}
        <main className="admin-content"><Outlet /></main>
      </div>
    </div>
  );
}
