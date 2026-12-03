import { useEffect, useState } from 'react';
import api from '../../services/api';
import LoadingState from '../../components/LoadingState';
import UploadProgress from '../../components/UploadProgress';
import { resolveImageUrl } from '../../services/imageUrl.js';

const initialSettings = {
  name: '',
  description: '',
  address: '',
  phone: '',
  openingHours: '',
  logoUrl: '',
  acceptingOrders: false,
};

export default function Settings() {
  const [settings, setSettings] = useState(initialSettings);
  const [logoFile, setLogoFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [uploadProgress, setUploadProgress] = useState(null);
  const [availabilitySaving, setAvailabilitySaving] = useState(false);

  function chooseLogo(event) {
    const file = event.target.files?.[0];
    if (!file) {
      setLogoFile(null);
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPEG, PNG, or WebP logo image.');
      event.target.value = '';
      setLogoFile(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Logo image must be 5 MB or smaller.');
      event.target.value = '';
      setLogoFile(null);
      return;
    }
    setError('');
    setLogoFile(file);
  }

  useEffect(() => {
    let active = true;
    api.get('/restaurant/settings')
      .then((response) => {
        if (active) setSettings({ ...initialSettings, ...response.data.data.restaurant });
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Could not load restaurant settings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const { name, description, address, phone, openingHours } = settings;
      const response = await api.put('/restaurant/settings', { name, description, address, phone, openingHours });
      setSettings({ ...settings, ...response.data.data.restaurant });
      if (logoFile) {
        setUploadProgress(0);
        const formData = new FormData();
        formData.append('image', logoFile);
        const logoResponse = await api.put('/restaurant/logo', formData, {
          onUploadProgress: (progressEvent) => {
            if (progressEvent.total) setUploadProgress(Math.round((progressEvent.loaded / progressEvent.total) * 100));
          },
        });
        setSettings((current) => ({ ...current, ...logoResponse.data.data.restaurant }));
        setLogoFile(null);
      }
      setMessage('Restaurant settings saved.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save restaurant settings.');
    } finally {
      setUploadProgress(null);
      setSaving(false);
    }
  }

  async function removeLogo() {
    if (!window.confirm('Remove the restaurant logo?')) return;
    try {
      const response = await api.delete('/restaurant/logo');
      setSettings((current) => ({ ...current, ...response.data.data.restaurant }));
      setLogoFile(null);
      setMessage('Restaurant logo removed.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not remove restaurant logo.');
    }
  }

  async function setAcceptingOrders(acceptingOrders) {
    setAvailabilitySaving(true);
    setError('');
    try {
      const response = await api.patch('/restaurant/settings/accepting-orders', { acceptingOrders });
      setSettings((current) => ({ ...current, ...response.data.data.restaurant }));
      setMessage(acceptingOrders ? 'Online orders are now enabled.' : 'Online orders are now disabled.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update order availability.');
    } finally {
      setAvailabilitySaving(false);
    }
  }

  if (loading) return <LoadingState message="Loading restaurant settings..." />;

  return (
    <section className="settings-page">
      <div className="page-heading"><div><p className="eyebrow">Restaurant profile</p><h1>Settings</h1></div></div>
      {error && <div className="error-banner">{error}</div>}
      {message && <div className="success-banner">{message}</div>}
      <form className="panel settings-form" onSubmit={submit}>
        <div className="settings-fields">
          <label>Restaurant name<input value={settings.name} onChange={(event) => setSettings({ ...settings, name: event.target.value })} required maxLength="120" /></label>
          <label>Contact phone<input value={settings.phone} onChange={(event) => setSettings({ ...settings, phone: event.target.value })} required maxLength="40" /></label>
          <label>Address<input value={settings.address} onChange={(event) => setSettings({ ...settings, address: event.target.value })} required maxLength="300" /></label>
          <label>Opening hours<input value={settings.openingHours} onChange={(event) => setSettings({ ...settings, openingHours: event.target.value })} required maxLength="200" /></label>
          <label className="settings-description">Description<textarea rows="5" value={settings.description} onChange={(event) => setSettings({ ...settings, description: event.target.value })} maxLength="1000" /></label>
        </div>
        <div className="panel order-availability-setting">
          <h2>Online ordering</h2>
          <p className="field-hint">Ordering is disabled by default. Turn it on only when your menu and delivery areas are ready.</p>
          <label className="checkbox-label"><input type="checkbox" checked={settings.acceptingOrders === true} disabled={availabilitySaving} onChange={(event) => setAcceptingOrders(event.target.checked)} />Accept online orders</label>
        </div>
        <div className="logo-setting">
          <h2>Restaurant logo</h2>
          {settings.logoUrl && <img className="logo-preview" src={resolveImageUrl(settings.logoUrl)} alt="Restaurant logo" />}
          <label>Choose logo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseLogo} /></label>
          <p className="field-hint">JPEG, PNG, or WebP, up to 5 MB.</p>
          {logoFile && <p className="field-hint">Selected: {logoFile.name}</p>}
          <UploadProgress progress={uploadProgress} />
          {settings.logoUrl && <button className="button button-ghost" type="button" onClick={removeLogo}>Remove logo</button>}
        </div>
        <button className="button button-primary settings-submit" type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save settings'}</button>
      </form>
    </section>
  );
}
