import { Link } from 'react-router-dom';
import { useCart } from '../context/useCart';
import { formatInrOrDash } from '../utils/currency';
import EmptyState from '../components/EmptyState';

export default function CartPage() {
  const cart = useCart();
  const subtotal = cart.items.reduce((sum, item) => sum + Number(item.price || 0) * item.quantity, 0);
  if (!cart.items.length) return <section className="menu-page"><EmptyState title="Your cart is empty" message="Browse the menu and add something you love." /><Link className="button button-primary" to="/menu">Browse menu</Link></section>;
  return (
    <section className="menu-page order-page">
      <p className="eyebrow">Your selection</p><h1 className="order-title">Your cart</h1>
      <div className="panel order-lines">
        {cart.items.map((item) => (
          <article className="cart-line" key={item.foodId}>
            <div><h2>{item.name}{item.deleted ? ' (removed)' : ''}</h2><p>{formatInrOrDash(item.price)} each</p>{item.isAvailable === false && <p className="error-copy">Currently unavailable. Remove this item to continue.</p>}</div>
            <div className="quantity-controls" aria-label={`${item.name} quantity controls`}>
              <button type="button" aria-label={`Decrease ${item.name} quantity`} onClick={() => cart.setQuantity(item.foodId, item.quantity - 1)}>−</button>
              <span>{item.quantity}</span>
              <button type="button" aria-label={`Increase ${item.name} quantity`} disabled={item.quantity >= 99} onClick={() => cart.setQuantity(item.foodId, item.quantity + 1)}>+</button>
              <button className="text-button" type="button" onClick={() => cart.remove(item.foodId)}>Remove</button>
            </div>
          </article>
        ))}
        <div className="order-total-row"><strong>Estimated subtotal</strong><strong>{formatInrOrDash(subtotal)}</strong></div>
        <p className="field-hint">Delivery charge is confirmed after PIN code validation.</p>
        <Link className="button button-primary" to="/checkout">Continue to checkout</Link>
      </div>
    </section>
  );
}
