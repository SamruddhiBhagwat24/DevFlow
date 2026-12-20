import { useId, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const navId = useId();

  const [loggingOut, setLoggingOut] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  }

  const isDashboardActive = location.pathname.startsWith('/dashboard');
  const isProjectsActive =
    location.pathname === '/' || location.pathname.startsWith('/projects');
  const isTasksActive = location.pathname.startsWith('/tasks');
  const isIssuesActive = location.pathname.startsWith('/issues');

  return (
    <header className="workspace-header">
      <div className="workspace-brand">
        <Link to="/projects" className="brand-badge">
          DevFlow
        </Link>

        <button
          type="button"
          className="secondary-button nav-toggle"
          aria-expanded={menuOpen}
          aria-controls={navId}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          {menuOpen ? 'Close menu' : 'Menu'}
        </button>

        <nav
          id={navId}
          aria-label="Main navigation"
          className={menuOpen ? 'main-nav main-nav-open' : 'main-nav'}
        >
          <Link
            to="/dashboard"
            className={isDashboardActive ? 'nav-link nav-link-active' : 'nav-link'}
            onClick={() => setMenuOpen(false)}
          >
            Dashboard
          </Link>
          <Link
            to="/projects"
            className={isProjectsActive ? 'nav-link nav-link-active' : 'nav-link'}
            onClick={() => setMenuOpen(false)}
          >
            Projects
          </Link>
          <Link
            to="/tasks"
            className={isTasksActive ? 'nav-link nav-link-active' : 'nav-link'}
            onClick={() => setMenuOpen(false)}
          >
            Tasks
          </Link>
          <Link
            to="/issues"
            className={isIssuesActive ? 'nav-link nav-link-active' : 'nav-link'}
            onClick={() => setMenuOpen(false)}
          >
            Bug Tracker
          </Link>
        </nav>
      </div>

      <div className="workspace-user">
        <span className="user-name">{user?.name}</span>
        <span className="role-pill">{user?.role}</span>
        <button
          type="button"
          className="secondary-button"
          onClick={handleLogout}
          disabled={loggingOut}
        >
          {loggingOut ? 'Signing out...' : 'Log out'}
        </button>
      </div>
    </header>
  );
}
