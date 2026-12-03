import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../../services/api';
import LoadingState from '../../components/LoadingState';
import EmptyState from '../../components/EmptyState';

export default function Dashboard() {
  const [analytics, setAnalytics] = useState(null);
  const [qr, setQr] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [qrError, setQrError] = useState('');
  const [incomingOrders, setIncomingOrders] = useState(0);

  useEffect(() => {
    let active = true;
    async function loadDashboard() {
      try {
        const response = await api.get('/analytics/dashboard');
        if (active) setAnalytics(response.data.data);
      } catch (requestError) {
        if (active) setError(requestError.response?.data?.message || 'Could not load analytics.');
      } finally {
        if (active) setLoading(false);
      }

      try {
        const response = await api.get('/qr');
        if (active) setQr(response.data.data.qrMenu);
      } catch (requestError) {
        if (active) setQrError(requestError.response?.data?.message || 'QR preview is not available.');
      }
      try {
        const response = await api.get('/orders', { params: { status: 'CONFIRMED', limit: 1 } });
        if (active) setIncomingOrders(response.data.data.total || 0);
      } catch { /* Keep existing dashboard usable if the orders panel is unavailable. */ }
    }
    loadDashboard();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    async function refreshIncoming() {
      try {
        const response = await api.get('/orders', { params: { status: 'CONFIRMED', limit: 1 } });
        if (active) setIncomingOrders(response.data.data.total || 0);
      } catch { /* Preserve dashboard availability if order APIs are not ready. */ }
    }
    const timer = window.setInterval(refreshIncoming, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  if (loading) return <LoadingState message="Loading dashboard data..." />;

  return (
    <section>
      <div className="page-heading"><div><p className="eyebrow">Overview</p><h1>Dashboard</h1></div></div>
      <Link className="panel incoming-orders-link" to="/admin/orders"><span>Incoming confirmed orders</span><strong>{incomingOrders}</strong></Link>
      {error && <div className="error-banner">{error}</div>}
      {!analytics ? <EmptyState title="Analytics unavailable" message="Check the database connection and try again." /> : (
        <>
          <div className="stat-grid">
            <article><span>Total foods</span><strong>{analytics.totalFoods}</strong></article>
            <article><span>Categories</span><strong>{analytics.totalCategories}</strong></article>
            <article><span>Available</span><strong>{analytics.availableFoods}</strong></article>
            <article><span>Unavailable</span><strong>{analytics.unavailableFoods}</strong></article>
          </div>
          <div className="charts-grid">
            <article className="panel chart-panel">
              <h2>Foods by category</h2>
              {analytics.categoryDistribution.length === 0 ? <EmptyState title="No menu data yet" /> : (
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={analytics.categoryDistribution} margin={{ top: 10, right: 12, left: -18, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#22543d" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </article>
            <article className="panel chart-panel">
              <h2>Menu growth</h2>
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={analytics.menuGrowth} margin={{ top: 10, right: 12, left: -18, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="foodsAdded" stroke="#c79a52" strokeWidth={3} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </article>
          </div>
        </>
      )}
      <article className="panel dashboard-qr">
        <div><p className="eyebrow">Customer access</p><h2>Public menu QR code</h2>
          {qrError && <p className="field-hint">{qrError}</p>}
          <Link className="button button-ghost" to="/admin/qr">Manage QR code</Link>
        </div>
        {qr && <img src={qr.qrImageUrl} alt="QR code for the public menu" />}
      </article>
    </section>
  );
}
