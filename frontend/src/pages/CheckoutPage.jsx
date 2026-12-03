import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useCart } from '../context/useCart';
import { formatInrOrDash } from '../utils/currency';
import { formatPaise } from '../utils/orderMoney';
import { CHECKOUT_ATTEMPT_WINDOW_MS, createCheckoutAttemptManager } from '../utils/checkoutAttempt';

const initial = { name: '', phone: '', address: '', pinCode: '', specialInstructions: '' };

export default function CheckoutPage() {
  const cart = useCart();
  const navigate = useNavigate();
  const [attemptManager] = useState(() => createCheckoutAttemptManager());
  const [form, setForm] = useState(() => attemptManager.attempt
    ? { ...attemptManager.attempt.payload.customer, specialInstructions: attemptManager.attempt.payload.specialInstructions }
    : initial);
  const [delivery, setDelivery] = useState(null);
  const [pinLoading, setPinLoading] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState('');
  const [hasAttempt, setHasAttempt] = useState(attemptManager.hasAttempt);
  const [needsVerification, setNeedsVerification] = useState(attemptManager.needsVerification);
  const [attemptExpired, setAttemptExpired] = useState(attemptManager.expired);
  const [cleanupFailed, setCleanupFailed] = useState(attemptManager.cleanupFailed);
  const [verifiedNoOrder, setVerifiedNoOrder] = useState(false);
  const [completedTracking, setCompletedTracking] = useState(null);
  const subtotal = useMemo(() => cart.items.reduce((sum, item) => sum + Number(item.price || 0) * item.quantity, 0), [cart.items]);

  useEffect(() => {
    if (!attemptManager.hasAttempt) return undefined;
    const expiresAt = attemptManager.attempt.createdAt + CHECKOUT_ATTEMPT_WINDOW_MS;
    const timer = window.setTimeout(() => {
      attemptManager.expireIfNeeded();
      setHasAttempt(attemptManager.hasAttempt);
      setNeedsVerification(attemptManager.needsVerification);
      setAttemptExpired(attemptManager.expired);
      setCleanupFailed(attemptManager.cleanupFailed);
      if (attemptManager.expired) {
        setForm(initial);
        setDelivery(null);
      }
    }, Math.max(0, expiresAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [attemptManager, hasAttempt]);

  function update(field, value) {
    if (hasAttempt || needsVerification) return;
    setForm((current) => ({ ...current, [field]: value }));
    if (field === 'pinCode') setDelivery(null);
  }

  async function checkPin(event) {
    event.preventDefault();
    setError('');
    setPinLoading(true);
    try {
      const response = await api.get(`/delivery/pins/lookup/${encodeURIComponent(form.pinCode)}`);
      setDelivery(response.data.data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not check this PIN code.');
    } finally {
      setPinLoading(false);
    }
  }

  async function placeOrder(event) {
    event.preventDefault();
    setError('');
    if (needsVerification) {
      return setError('Verify with the restaurant that no order was placed before starting another checkout attempt.');
    }

    let payload;
    if (attemptManager.hasAttempt) {
      // A replay must submit the exact original payload. The server checks the
      // idempotency key before revalidating the current menu configuration.
      payload = attemptManager.attempt.payload;
    } else {
      if (!cart.items.length) return setError('Your cart is empty.');
      try {
        const menuResponse = await api.get('/menu');
        const menu = menuResponse.data.data;
        cart.replaceFromMenu(menu.foods);
        if (!menu.restaurant.acceptingOrders) return setError('The restaurant is not accepting online orders right now.');
        const currentFoods = new Map(menu.foods.map((food) => [food._id, food]));
        const invalid = cart.items.some((item) => !currentFoods.get(item.foodId)?.isAvailable);
        if (invalid) return setError('One or more items are unavailable or have been removed. Review your cart and try again.');
      } catch (requestError) {
        return setError(requestError.response?.data?.message || 'Could not refresh the menu. Please retry.');
      }
      if (cart.items.some((item) => item.isAvailable === false || item.deleted)) return setError('Remove unavailable items before placing your order.');
      if (!delivery?.serviceable || delivery.pinCode !== form.pinCode) return setError('Check a serviceable PIN code before placing your order.');
      if (Math.round(subtotal * 100) < delivery.minimumOrderPaise) return setError(`The minimum order subtotal is ${formatPaise(delivery.minimumOrderPaise)}.`);
      payload = {
        items: cart.items.map(({ foodId, quantity }) => ({ foodId, quantity })),
        customer: { name: form.name, phone: form.phone, address: form.address, pinCode: form.pinCode },
        specialInstructions: form.specialInstructions,
      };
    }

    setPlacing(true);
    try {
      const attempt = attemptManager.getOrCreate(payload);
      setHasAttempt(true);
      const response = await api.post('/orders', attempt.payload, { headers: { 'Idempotency-Key': attempt.key } });
      const recoveryDataCleared = attemptManager.clearAfterSuccess();
      setHasAttempt(false);
      cart.clear();
      const { trackingToken, ...confirmation } = response.data.data;
      if (!recoveryDataCleared) {
        setCleanupFailed(true);
        setForm(initial);
        setCompletedTracking({ trackingToken, confirmation });
        return;
      }
      navigate(`/track#${encodeURIComponent(trackingToken)}`, { replace: false, state: { confirmation: true, order: confirmation } });
    } catch (requestError) {
      if (attemptManager.hasAttempt) setHasAttempt(true);
      setNeedsVerification(attemptManager.needsVerification);
      setAttemptExpired(attemptManager.expired);
      setCleanupFailed(attemptManager.cleanupFailed);
      if (attemptManager.expired) {
        setForm(initial);
        setDelivery(null);
      }
      setError(requestError.code === 'CHECKOUT_RECOVERY_UNAVAILABLE'
        ? 'This browser cannot preserve checkout recovery information. No order request was sent. Please enable session storage or use another browser.'
        : requestError.code === 'CHECKOUT_ATTEMPT_PAYLOAD_MISMATCH'
          ? 'This attempt is tied to its original details. Verify with the restaurant that no order was placed before starting another attempt.'
          : requestError.code === 'CHECKOUT_ATTEMPT_EXPIRED'
            ? 'The 24-hour retry window has expired. Contact the restaurant to verify whether the order exists before starting another attempt.'
          : 'We could not confirm whether the order was created. Retry this same checkout attempt. Do not start another attempt until you verify the previous order with the restaurant.');
    } finally {
      setPlacing(false);
    }
  }

  if (completedTracking) {
    return (
      <section className="menu-page order-page">
        <div className="success-banner" role="status">Your order is confirmed.</div>
        {cleanupFailed && <div className="error-banner" role="alert">This browser could not verify removal of the saved checkout details. Some customer data may remain in this tab until the 24-hour cleanup runs. You can clear this site’s browser storage to remove it sooner.</div>}
        <button className="button button-primary" type="button" onClick={() => navigate(`/track#${encodeURIComponent(completedTracking.trackingToken)}`, { replace: false, state: { confirmation: true, order: completedTracking.confirmation } })}>Track this order</button>
      </section>
    );
  }

  if (!cart.items.length && !hasAttempt && !needsVerification) return <section className="menu-page"><h1 className="order-title">Nothing to check out</h1><Link to="/menu">Return to menu</Link></section>;

  function startNewAttempt() {
    try {
      attemptManager.startNewAttempt({ verifiedNoOrder });
      setHasAttempt(false);
      setNeedsVerification(false);
      setAttemptExpired(false);
      setCleanupFailed(false);
      setVerifiedNoOrder(false);
      setForm(initial);
      setDelivery(null);
      setError('');
    } catch (recoveryError) {
      setCleanupFailed(attemptManager.cleanupFailed);
      setError(recoveryError.code === 'CHECKOUT_STORAGE_CLEANUP_FAILED'
        ? 'Saved checkout details could not be removed. No new attempt was started. Restore browser storage access or clear this site’s storage, then verify the order with the restaurant.'
        : 'Confirm that you verified whether an order exists before starting a new attempt.');
    }
  }

  return (
    <section className="menu-page order-page">
      <p className="eyebrow">Delivery details</p><h1 className="order-title">Checkout</h1>
      {error && <div className="error-banner" role="alert">{error}</div>}
      {needsVerification && <div className="error-banner" role="alert">
        {cleanupFailed
          ? 'The previous checkout could not be safely recovered. This browser could not confirm or remove all saved customer details, so no new attempt is allowed. Contact the restaurant to verify the order and clear this site’s storage before retrying.'
          : attemptExpired
            ? 'The 24-hour retry window has expired or its saved recovery data is invalid. Saved checkout details were removed. Contact the restaurant to verify whether the order exists before starting another attempt.'
            : 'A previous checkout may have been submitted, but its retry key could not be recovered. Contact the restaurant to verify the order before starting another attempt.'}
      </div>}
      {hasAttempt && <div className="success-banner" role="status">This checkout is locked to its original details. Retrying sends the same request with the same idempotency key.</div>}
      <form className="panel checkout-form" onSubmit={placeOrder}>
        <label>Name<input autoComplete="name" minLength="2" maxLength="120" required disabled={hasAttempt || needsVerification} value={form.name} onChange={(event) => update('name', event.target.value)} /></label>
        <label>Phone number<input autoComplete="tel" type="tel" minLength="7" maxLength="20" pattern="\+?[0-9 ()-]{7,20}" required disabled={hasAttempt || needsVerification} value={form.phone} onChange={(event) => update('phone', event.target.value)} /></label>
        <label>Full delivery address<textarea autoComplete="street-address" minLength="8" maxLength="500" required disabled={hasAttempt || needsVerification} value={form.address} onChange={(event) => update('address', event.target.value)} /></label>
        <div className="pin-check-row"><label>PIN code<input inputMode="numeric" autoComplete="postal-code" pattern="[0-9]{6}" maxLength="6" required disabled={hasAttempt || needsVerification} value={form.pinCode} onChange={(event) => update('pinCode', event.target.value.replace(/\D/g, '').slice(0, 6))} /></label><button className="button button-ghost" type="button" onClick={checkPin} disabled={pinLoading || form.pinCode.length !== 6}>{pinLoading ? 'Checking…' : 'Check delivery'}</button></div>
        {delivery && <div className={delivery.serviceable ? 'success-banner' : 'error-banner'} role="status">
          {delivery.serviceable ? <>{formatPaise(delivery.deliveryChargePaise)} delivery · Minimum {formatPaise(delivery.minimumOrderPaise)} · About {delivery.estimatedDeliveryMinutes} minutes</> : 'Delivery is unavailable for this PIN code.'}
        </div>}
        <label>Special instructions (optional)<textarea maxLength="500" disabled={hasAttempt || needsVerification} value={form.specialInstructions} onChange={(event) => update('specialInstructions', event.target.value)} /></label>
        <div className="order-total-row"><span>Subtotal</span><strong>{formatInrOrDash(subtotal)}</strong></div>
        <div className="order-total-row"><span>Delivery</span><strong>{delivery?.serviceable ? formatPaise(delivery.deliveryChargePaise) : 'Check PIN'}</strong></div>
        {delivery?.serviceable && <div className="order-total-row"><strong>Total</strong><strong>{formatPaise(Math.round(subtotal * 100) + delivery.deliveryChargePaise)}</strong></div>}
        <button className="button button-primary" type="submit" disabled={placing || needsVerification || (!hasAttempt && (!delivery?.serviceable || Math.round(subtotal * 100) < (delivery?.minimumOrderPaise || 0)))}>{placing ? 'Submitting…' : hasAttempt ? 'Retry same checkout attempt' : 'Place order'}</button>
      </form>
      {(hasAttempt || needsVerification) && <div className="panel checkout-recovery">
        <label className="checkbox-label"><input type="checkbox" checked={verifiedNoOrder} onChange={(event) => setVerifiedNoOrder(event.target.checked)} />I contacted the restaurant and verified that no order was placed.</label>
        <button className="button button-ghost" type="button" disabled={!verifiedNoOrder || placing} onClick={startNewAttempt}>Start a new checkout attempt</button>
      </div>}
    </section>
  );
}
