import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { formatPaise } from '../utils/orderMoney';

const TOKEN_KEY = 'dineflow-tracking-token';
const ORDER_STEPS = ['CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED'];

export default function OrderTrackingPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [token, setToken] = useState('');
  const [order, setOrder] = useState(location.state?.order || null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [copyMessage, setCopyMessage] = useState('');

  useEffect(() => {
    let active = true;
    let activeToken = '';
    const bootstrapTimer = window.setTimeout(() => {
      const fragmentToken = window.location.hash.slice(1);
      let recovered = '';
      if (fragmentToken) {
        try { recovered = decodeURIComponent(fragmentToken); } catch { recovered = ''; }
        if (recovered) {
          try { window.sessionStorage.setItem(TOKEN_KEY, recovered); } catch { /* The original fragment still supports this page session. */ }
        }
        window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}`);
      } else {
        try { recovered = window.sessionStorage.getItem(TOKEN_KEY) || ''; } catch { recovered = ''; }
      }
      activeToken = recovered;
      setToken(recovered);
      async function load() {
        if (!recovered) {
          setError('This tracking link is incomplete. Open the original order link again.');
          setLoading(false);
          return;
        }
        try {
          const response = await api.post('/orders/track', { token: recovered });
          if (active) { setOrder(response.data.data); setError(''); }
        } catch (requestError) {
          if (active) {
            if (requestError.response?.status === 404) {
              try { window.sessionStorage.removeItem(TOKEN_KEY); } catch { /* Best-effort storage cleanup. */ }
              setToken('');
            }
            setError(requestError.response?.data?.message || 'Could not load order status.');
          }
        } finally {
          if (active) setLoading(false);
        }
      }
      load();
    }, 0);
    const interval = window.setInterval(() => {
      const recovered = activeToken;
      if (!recovered) return;
      api.post('/orders/track', { token: recovered }).then((response) => {
        if (active) setOrder(response.data.data);
      }).catch(() => {});
    }, 15000);
    return () => { active = false; window.clearTimeout(bootstrapTimer); window.clearInterval(interval); };
  }, [location.key]);

  function forget() {
    try { window.sessionStorage.removeItem(TOKEN_KEY); } catch { /* Best-effort storage cleanup. */ }
    setToken('');
    setOrder(null);
    navigate('/menu', { replace: true });
  }

  async function copyTrackingLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/track#${encodeURIComponent(token)}`);
      setCopyMessage('Private tracking link copied.');
    } catch {
      setCopyMessage('Copy is unavailable in this browser. Open the original order link to track again.');
    }
  }

  return (
    <section className="menu-page order-page tracking-page">
      <p className="eyebrow">Order tracking</p><h1 className="order-title">Your order</h1>
      {location.state?.confirmation && <div className="success-banner" role="status">Your order is confirmed. Keep this private tracking link to check its progress.</div>}
      {loading && <p role="status">Loading status…</p>}
      {error && <div className="error-banner" role="alert">{error}</div>}
      {order && <div className="panel tracking-card">
        <p>Order <strong>{order.orderNumber}</strong></p>
        <h2>{order.status.replaceAll('_', ' ')}</h2>
        <ol className="status-steps">{ORDER_STEPS.map((status) => <li className={ORDER_STEPS.indexOf(status) <= ORDER_STEPS.indexOf(order.status) ? 'complete' : ''} key={status}>{status.replaceAll('_', ' ')}</li>)}</ol>
        <ul>{order.items.map((item, index) => <li key={`${item.name}-${index}`}>{item.quantity} × {item.name}</li>)}</ul>
        {Number.isSafeInteger(order.totalPaise) && <p>Total: <strong>{formatPaise(order.totalPaise)}</strong></p>}
        <p className="field-hint">Tracking link is private to you. Keep it safe.</p>
      </div>}
      {token && <button className="button button-ghost forget-tracking" type="button" onClick={forget}>Forget this tracking link</button>}
      {token && <button className="button button-ghost" type="button" onClick={copyTrackingLink}>Copy private tracking link</button>}
      {copyMessage && <p role="status" className="field-hint">{copyMessage}</p>}
      <p><Link to="/menu">Return to menu</Link></p>
    </section>
  );
}
