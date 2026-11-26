import { useEffect, useState } from 'react';
import api from '../../services/api';
import LoadingState from '../../components/LoadingState';

export default function QrManagement() {
  const [qr, setQr] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/qr')
      .then((response) => {
        if (active) setQr(response.data.data.qrMenu);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Could not load QR code.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function regenerate() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await api.post('/qr/generate');
      setQr(response.data.data.qrMenu);
      setMessage('QR code generated from the configured public menu URL.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not generate QR code.');
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(qr.menuUrl);
      setMessage('Public menu link copied.');
    } catch {
      setError('Clipboard access was denied by the browser.');
    }
  }

  if (loading) return <LoadingState message="Loading menu QR code..." />;

  return (
    <section className="qr-page">
      <div className="page-heading"><div><p className="eyebrow">Share your menu</p><h1>Menu QR code</h1></div></div>
      {error && <div className="error-banner">{error}</div>}
      {message && <div className="success-banner">{message}</div>}
      <div className="panel qr-panel">
        {qr && <img className="qr-preview" src={qr.qrImageUrl} alt="QR code opening the public restaurant menu" />}
        {qr && <p className="qr-link">{qr.menuUrl}</p>}
        <div className="form-actions qr-actions">
          <button className="button button-primary" type="button" onClick={regenerate} disabled={busy}>{busy ? 'Generating...' : 'Generate QR code'}</button>
          {qr && <a className="button button-ghost" href={qr.qrImageUrl} download="dineflow-menu-qr.png">Download PNG</a>}
          {qr && <button className="button button-ghost" type="button" onClick={copyLink}>Copy menu link</button>}
          {qr && <button className="button button-ghost" type="button" onClick={() => window.print()}>Print</button>}
        </div>
        <p className="field-hint">The QR code only contains the configured public `/menu` URL.</p>
      </div>
    </section>
  );
}
