import { useCallback, useEffect, useState } from 'react';
import api from '../../services/api';
import LoadingState from '../../components/LoadingState';
import EmptyState from '../../components/EmptyState';
import { formatPaise } from '../../utils/orderMoney';

const statuses = ['CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED'];

export default function Orders() {
  const [orders, setOrders] = useState([]);
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = { limit: 100 };
      if (status) params.status = status;
      if (from) params.from = new Date(`${from}T00:00:00`).toISOString();
      if (to) params.to = new Date(`${to}T23:59:59.999`).toISOString();
      const response = await api.get('/orders', { params });
      setOrders(response.data.data.orders);
      setError('');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not load orders.');
    } finally { setLoading(false); }
  }, [status, from, to]);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => { load(); }, 0);
    const refreshTimer = window.setInterval(() => { load(); }, 30000);
    return () => { window.clearTimeout(initialTimer); window.clearInterval(refreshTimer); };
  }, [load]);

  async function advance(order) {
    const index = statuses.indexOf(order.status);
    const next = statuses[index + 1];
    if (!next) return;
    try {
      await api.patch(`/orders/${order._id}/status`, { status: next });
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not advance this order.');
    }
  }

  return (
    <section>
      <div className="page-heading"><div><p className="eyebrow">Kitchen and delivery</p><h1>Orders</h1></div></div>
      {error && <div className="error-banner" role="alert">{error}</div>}
      <div className="panel order-filters">
        <label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option><option value="PENDING">Legacy PENDING</option>{statuses.map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}</select></label>
        <label>From<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
        <label>To<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
      </div>
      {loading ? <LoadingState message="Loading orders…" /> : orders.length === 0 ? <EmptyState title="No orders found" /> : (
        <div className="orders-list">{orders.map((order) => {
          const currentIndex = statuses.indexOf(order.status);
          return <article className="panel admin-order-card" key={order._id}>
            <div className="order-card-heading"><div><p className="eyebrow">{order.orderNumber || 'Legacy order'}</p><h2>{order.status.replaceAll('_', ' ')}</h2></div><strong>{Number.isSafeInteger(order.totalPaise) ? formatPaise(order.totalPaise) : `₹${Number(order.totalAmount || 0).toFixed(2)}`}</strong></div>
            <p><strong>{order.customerName || 'Customer'}</strong> · {order.customerPhone || 'No phone recorded'}</p>
            {order.customerAddress && <p>{order.customerAddress}</p>}
            {order.deliveryPinCode && <p>PIN {order.deliveryPinCode}</p>}
            <ul>{(order.items || []).map((item, index) => <li key={`${item.foodId || item.name}-${index}`}>{item.quantity} × {item.name} {Number.isSafeInteger(item.lineTotalPaise) ? `· ${formatPaise(item.lineTotalPaise)}` : ''}</li>)}</ul>
            {order.specialInstructions && <p><strong>Instructions:</strong> {order.specialInstructions}</p>}
            <p className="field-hint">Placed {new Date(order.createdAt).toLocaleString()}</p>
            {order.schemaVersion === 2 && currentIndex >= 0 && currentIndex < statuses.length - 1 && <button className="button button-primary" type="button" onClick={() => advance(order)}>Advance to {statuses[currentIndex + 1].replaceAll('_', ' ')}</button>}
            {order.status === 'PENDING' && <p className="field-hint">Legacy order · status is read-only.</p>}
          </article>;
        })}</div>
      )}
    </section>
  );
}
