import { Link } from 'react-router-dom';
import { useCart } from '../context/useCart';

export default function Navbar() {
  const { items } = useCart();
  const count = items.reduce((total, item) => total + item.quantity, 0);
  return (
    <header className="public-navbar">
      <Link className="brand" to="/menu"><span className="brand-mark">D</span><span>DineFlow</span></Link>
      <Link className="button button-ghost" to="/cart" aria-label={`Shopping cart with ${count} items`}>Cart ({count})</Link>
    </header>
  );
}
