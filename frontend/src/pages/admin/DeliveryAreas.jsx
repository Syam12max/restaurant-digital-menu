import { useEffect, useState } from 'react';
import api from '../../services/api';
import LoadingState from '../../components/LoadingState';
import EmptyState from '../../components/EmptyState';
import { formatPaise, rupeesToPaise } from '../../utils/orderMoney';

const blank = { pinCode: '', charge: '', minimum: '', eta: '45' };

export default function DeliveryAreas() {
  const [pins, setPins] = useState([]);
  const [form, setForm] = useState(blank);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState(null);

  async function load() {
    try { const response = await api.get('/delivery/pins'); setPins(response.data.data.pins); }
    catch (requestError) { setError(requestError.response?.data?.message || 'Could not load delivery areas.'); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    const timer = window.setTimeout(() => { load(); }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function save(event) {
    event.preventDefault();
    setError('');
    try {
      const payload = {
        deliveryChargePaise: rupeesToPaise(form.charge),
        minimumOrderPaise: rupeesToPaise(form.minimum),
        estimatedDeliveryMinutes: Number(form.eta),
      };
      if (editingId) await api.patch(`/delivery/pins/${editingId}`, payload);
      else await api.post('/delivery/pins', { pinCode: form.pinCode, ...payload, isEnabled: true });
      setEditingId(null);
      setForm(blank);
      await load();
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not add this PIN code.'); }
  }

  function edit(pin) {
    setEditingId(pin._id);
    setForm({ pinCode: pin.pinCode, charge: (pin.deliveryChargePaise / 100).toFixed(2), minimum: (pin.minimumOrderPaise / 100).toFixed(2), eta: String(pin.estimatedDeliveryMinutes) });
  }

  async function toggle(pin) {
    setError('');
    try { await api.patch(`/delivery/pins/${pin._id}`, { isEnabled: !pin.isEnabled }); await load(); }
    catch (requestError) { setError(requestError.response?.data?.message || 'Could not update this delivery area.'); }
  }

  return (
    <section>
      <div className="page-heading"><div><p className="eyebrow">Delivery settings</p><h1>Delivery areas</h1></div></div>
      {error && <div className="error-banner" role="alert">{error}</div>}
      <div className="admin-grid delivery-grid">
        <form className="panel form-panel" onSubmit={save}>
          <h2>{editingId ? 'Edit delivery area' : 'Add PIN code'}</h2>
          <label>Six-digit PIN<input inputMode="numeric" pattern="[0-9]{6}" maxLength="6" required disabled={Boolean(editingId)} value={form.pinCode} onChange={(event) => setForm({ ...form, pinCode: event.target.value.replace(/\D/g, '').slice(0, 6) })} /></label>
          <label>Delivery charge (INR)<input type="number" min="0" step="0.01" required value={form.charge} onChange={(event) => setForm({ ...form, charge: event.target.value })} /></label>
          <label>Minimum order (INR)<input type="number" min="0" step="0.01" required value={form.minimum} onChange={(event) => setForm({ ...form, minimum: event.target.value })} /></label>
          <label>Estimated delivery (minutes)<input type="number" min="1" max="1440" step="1" required value={form.eta} onChange={(event) => setForm({ ...form, eta: event.target.value })} /></label>
          <div className="form-actions"><button className="button button-primary" type="submit">{editingId ? 'Save delivery area' : 'Add delivery area'}</button>{editingId && <button className="button button-ghost" type="button" onClick={() => { setEditingId(null); setForm(blank); }}>Cancel</button>}</div>
        </form>
        <div className="panel table-panel">
          {loading ? <LoadingState /> : pins.length === 0 ? <EmptyState title="No delivery areas" message="Add serviceable PIN codes to start accepting orders." /> : (
            <table><thead><tr><th>PIN</th><th>Charge</th><th>Minimum</th><th>ETA</th><th>Status</th><th>Actions</th></tr></thead><tbody>
              {pins.map((pin) => <tr key={pin._id}><td>{pin.pinCode}</td><td>{formatPaise(pin.deliveryChargePaise)}</td><td>{formatPaise(pin.minimumOrderPaise)}</td><td>{pin.estimatedDeliveryMinutes} min</td><td><button className={`status ${pin.isEnabled ? 'status-on' : 'status-off'}`} type="button" onClick={() => toggle(pin)}>{pin.isEnabled ? 'Enabled' : 'Disabled'}</button></td><td><button type="button" onClick={() => edit(pin)}>Edit</button></td></tr>)}
            </tbody></table>
          )}
        </div>
      </div>
    </section>
  );
}
