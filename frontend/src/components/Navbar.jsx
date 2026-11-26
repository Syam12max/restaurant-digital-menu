import { Link } from 'react-router-dom';

export default function Navbar() {
  return (
    <header className="public-navbar">
      <Link className="brand" to="/menu"><span className="brand-mark">D</span><span>DineFlow</span></Link>
    </header>
  );
}
