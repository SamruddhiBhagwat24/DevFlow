import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { dashboardApi } from '../services/api';

function formatTimestamp(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function DashboardPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Admin';

  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      try {
        const data = await dashboardApi.getStats();
        if (active) {
          setDashboard(data);
          setError('');
        }
      } catch (err) {
        if (active) {
          setError(err?.response?.data?.message || 'Failed to load dashboard.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadDashboard();

    return () => {
      active = false;
    };
  }, []);

  const summary = dashboard?.summary || {};
  const projectCompletion = dashboard?.projectCompletion || [];
  const recentActivities = dashboard?.recentActivities || [];

  return (
    <div className="workspace-shell">
      <Navbar />

      <main>
        <div className="page-header">
          <div>
            <h1>Dashboard</h1>
            <p className="muted-text">
              {isAdmin
                ? 'Workspace-wide metrics across all projects, tasks, and bugs.'
                : 'Metrics scoped to your assigned projects.'}
            </p>
          </div>
        </div>

        {error && (
          <div className="form-alert" role="alert">
            {error}
          </div>
        )}

        {loading ? (
          <section className="panel-card" aria-live="polite">
            <p className="muted-text">Loading dashboard metrics...</p>
          </section>
        ) : !dashboard ? null : (
          <div className="details-stack">
            <section aria-label="Key metrics" className="kpi-grid">
              <article className="kpi-card">
                <span className="kpi-label">Total projects</span>
                <strong className="kpi-value">{summary.totalProjects ?? 0}</strong>
              </article>
              <article className="kpi-card">
                <span className="kpi-label">Total tasks</span>
                <strong className="kpi-value">{summary.totalTasks ?? 0}</strong>
              </article>
              <article className="kpi-card">
                <span className="kpi-label">Completed tasks</span>
                <strong className="kpi-value">{summary.completedTasks ?? 0}</strong>
              </article>
              <article className="kpi-card">
                <span className="kpi-label">Pending tasks</span>
                <strong className="kpi-value">{summary.pendingTasks ?? 0}</strong>
              </article>
              <article className="kpi-card">
                <span className="kpi-label">Overdue tasks</span>
                <strong className="kpi-value">{summary.overdueTasks ?? 0}</strong>
              </article>
              <article className="kpi-card">
                <span className="kpi-label">Open bugs</span>
                <strong className="kpi-value">{summary.openBugs ?? 0}</strong>
              </article>
            </section>

            <div className="dashboard-columns">
              <section className="panel-card" aria-label="Project completion chart">
                <h2 className="panel-title">Project completion</h2>
                {projectCompletion.length === 0 ? (
                  <p className="muted-text">No projects available yet.</p>
                ) : (
                  <ul className="chart-list">
                    {projectCompletion.map((proj) => (
                      <li key={proj.id} className="chart-item">
                        <div className="chart-header">
                          <Link to={`/projects/${proj.id}`} className="project-link">
                            {proj.name}
                          </Link>
                          <span className="muted-text">
                            {proj.completedTasks}/{proj.totalTasks} tasks ({proj.progress}%)
                          </span>
                        </div>
                        <div className="chart-bar-track" aria-hidden="true">
                          <div
                            className="chart-bar-fill"
                            style={{ width: `${proj.progress}%` }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="panel-card" aria-label="Recent activity">
                <h2 className="panel-title">Recent activity</h2>
                {recentActivities.length === 0 ? (
                  <p className="muted-text">No recent activity recorded yet.</p>
                ) : (
                  <ul className="activity-list">
                    {recentActivities.map((item) => (
                      <li key={item.id} className="activity-item">
                        <div className="activity-main">
                          <span className="activity-badge">{item.action}</span>
                          <strong>{item.title}</strong>
                          <span className="muted-text">in {item.projectName}</span>
                        </div>
                        <time
                          dateTime={item.timestamp}
                          className="activity-time"
                        >
                          {formatTimestamp(item.timestamp)}
                        </time>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
