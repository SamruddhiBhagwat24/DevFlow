import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function WorkspaceHomePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <main className="workspace-shell">
      <header className="workspace-header">
        <div className="workspace-brand">
          <span className="brand-badge">DevFlow</span>
          <span className="role-pill">{user?.role}</span>
        </div>
        <button
          type="button"
          className="secondary-button"
          onClick={handleLogout}
          disabled={loggingOut}
        >
          {loggingOut ? 'Signing out...' : 'Log out'}
        </button>
      </header>

      <section className="workspace-card">
        <h1>Welcome, {user?.name}</h1>
        <p className="muted-text">
          You are signed in as <strong>{user?.email}</strong> ({user?.role}).
        </p>
        <p className="phase-note">
          Phase 1 authentication is active. Project, task, bug tracking, and
          dashboard modules will be added in upcoming phases.
        </p>
      </section>
    </main>
  );
}
