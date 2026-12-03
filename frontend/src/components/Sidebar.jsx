import { NavLink } from 'react-router-dom';

export default function Sidebar() {
  return (
    <aside className="admin-sidebar">
      <div className="brand brand-light"><span className="brand-mark">D</span><span>DineFlow</span></div>
      <nav>
        <NavLink to="/admin/dashboard">Dashboard</NavLink>
        <NavLink to="/admin/foods">Foods</NavLink>
        <NavLink to="/admin/categories">Categories</NavLink>
        <NavLink to="/admin/orders">Orders</NavLink>
        <NavLink to="/admin/delivery-areas">Delivery areas</NavLink>
        <NavLink to="/admin/qr">QR code</NavLink>
        <NavLink to="/admin/settings">Settings</NavLink>
      </nav>
    </aside>
  );
}
