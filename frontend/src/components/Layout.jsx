import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { timezone } from '../api';

export default function Layout() {
  const { user, logout } = useAuth();
  const link = ({ isActive }) => (isActive ? 'nav-link active' : 'nav-link');

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <span className="brand">Event Portal</span>
          <nav className="nav">
            <NavLink to="/" end className={link}>Events</NavLink>
            {user.role === 'admin' && (
              <>
                <NavLink to="/admin/events" className={link}>Manage events</NavLink>
                <NavLink to="/admin/categories" className={link}>Categories</NavLink>
              </>
            )}
          </nav>
          <div className="user-box">
            <span className="muted small" title="Times are shown in your browser's time zone">{timezone}</span>
            <span className="user-name">{user.name} <span className={`badge ${user.role}`}>{user.role}</span></span>
            <button className="btn btn-ghost" onClick={logout}>Log out</button>
          </div>
        </div>
      </header>
      <main className="container">
        <Outlet />
      </main>
    </>
  );
}
