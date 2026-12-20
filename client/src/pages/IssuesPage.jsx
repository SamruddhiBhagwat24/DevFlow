import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import IssueForm from '../components/IssueForm';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { issuesApi, projectsApi } from '../services/api';

const SEVERITIES = ['Low', 'Medium', 'High', 'Critical'];
const STATUSES = ['Open', 'In Progress', 'Resolved'];

export default function IssuesPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Admin';

  const [issues, setIssues] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingIssue, setEditingIssue] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    let active = true;

    async function loadIssues() {
      try {
        const [issuesData, projectsData] = await Promise.all([
          issuesApi.list({
            search,
            projectId: projectFilter,
            severity: severityFilter,
            status: statusFilter,
          }),
          projectsApi.list(),
        ]);

        if (active) {
          setIssues(issuesData.issues || []);
          setProjects(projectsData.projects || []);
          setError('');
        }
      } catch (err) {
        if (active) {
          setError(err?.response?.data?.message || 'Failed to load bugs.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadIssues();

    return () => {
      active = false;
    };
  }, [search, projectFilter, severityFilter, statusFilter]);

  async function handleCreateIssue(payload) {
    const data = await issuesApi.create(payload);
    setIssues((prev) => [data.issue, ...prev]);
    setShowCreateForm(false);
    setStatusMessage(`Bug "${data.issue.title}" reported.`);
  }

  async function handleUpdateIssue(payload) {
    const data = await issuesApi.update(editingIssue.id, payload);
    setIssues((prev) =>
      prev.map((item) => (item.id === data.issue.id ? data.issue : item))
    );
    setEditingIssue(null);
    setStatusMessage(`Bug "${data.issue.title}" updated.`);
  }

  async function handleStatusChange(issueId, nextStatus) {
    setBusyId(issueId);
    setError('');
    setStatusMessage('');
    try {
      const data = await issuesApi.update(issueId, { status: nextStatus });
      setIssues((prev) =>
        prev.map((item) => (item.id === data.issue.id ? data.issue : item))
      );
      setStatusMessage(`Bug status updated to "${nextStatus}".`);
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to update bug status.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteIssue(issueId) {
    setBusyId(issueId);
    setError('');
    try {
      await issuesApi.remove(issueId);
      setIssues((prev) => prev.filter((item) => item.id !== issueId));
      setConfirmDeleteId(null);
      setStatusMessage('Bug deleted.');
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to delete bug.');
    } finally {
      setBusyId(null);
    }
  }

  function handleResetFilters() {
    setSearch('');
    setProjectFilter('');
    setSeverityFilter('');
    setStatusFilter('');
  }

  return (
    <div className="workspace-shell">
      <Navbar />

      <main>
        <div className="page-header">
          <div>
            <h1>Bug Tracker</h1>
            <p className="muted-text">
              Report bugs, track severity, and record resolution notes.
            </p>
          </div>

          <button
            type="button"
            className="primary-button inline-button"
            disabled={projects.length === 0}
            onClick={() => {
              setEditingIssue(null);
              setShowCreateForm((prev) => !prev);
              setStatusMessage('');
            }}
          >
            {showCreateForm ? 'Close form' : 'Report bug'}
          </button>
        </div>

        {statusMessage && (
          <div className="form-success" role="status">
            {statusMessage}
          </div>
        )}

        {error && (
          <div className="form-alert" role="alert">
            {error}
          </div>
        )}

        {showCreateForm && (
          <div className="section-spacer">
            <IssueForm
              projects={projects}
              isAdmin={isAdmin}
              onSubmit={handleCreateIssue}
              onCancel={() => setShowCreateForm(false)}
              submitLabel="Submit bug"
            />
          </div>
        )}

        {editingIssue && (
          <div className="section-spacer">
            <IssueForm
              key={editingIssue.id}
              projects={projects}
              initialData={editingIssue}
              isAdmin={isAdmin}
              onSubmit={handleUpdateIssue}
              onCancel={() => setEditingIssue(null)}
              submitLabel="Save update"
            />
          </div>
        )}

        <section className="panel-card section-spacer" aria-label="Filter bugs">
          <form
            className="filter-bar"
            onSubmit={(e) => e.preventDefault()}
            aria-label="Filter and search bugs"
          >
            <div className="form-field filter-search">
              <label htmlFor="issue-search">Search bugs</label>
              <input
                id="issue-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, description, or notes..."
              />
            </div>

            <div className="form-field">
              <label htmlFor="filter-issue-project">Project</label>
              <select
                id="filter-issue-project"
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
              >
                <option value="">All projects</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="filter-issue-severity">Severity</label>
              <select
                id="filter-issue-severity"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
              >
                <option value="">All severities</option>
                {SEVERITIES.map((sev) => (
                  <option key={sev} value={sev}>
                    {sev}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="filter-issue-status">Status</label>
              <select
                id="filter-issue-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">All statuses</option>
                {STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              className="secondary-button"
              onClick={handleResetFilters}
            >
              Reset
            </button>
          </form>
        </section>

        {loading ? (
          <section className="panel-card" aria-live="polite">
            <p className="muted-text">Loading bugs...</p>
          </section>
        ) : issues.length === 0 ? (
          <section className="panel-card">
            <h2>No bugs found</h2>
            <p className="muted-text">
              Report a bug or adjust your search and filter criteria.
            </p>
          </section>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-label="Bugs list"
            className="table-wrapper"
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th>Bug</th>
                  <th>Project</th>
                  <th>Assignee</th>
                  <th>Severity</th>
                  <th>Status</th>
                  <th>Resolution notes</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {issues.map((issue) => (
                  <tr key={issue.id}>
                    <th>
                      <span>{issue.title}</span>
                      {issue.description && (
                        <p className="table-subtext">{issue.description}</p>
                      )}
                    </th>
                    <td>
                      {issue.project ? (
                        <Link to={`/projects/${issue.project.id}`}>
                          {issue.project.name}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{issue.assignee ? issue.assignee.name : 'Unassigned'}</td>
                    <td>
                      <span
                        className={`priority-pill severity-${issue.severity.toLowerCase()}`}
                      >
                        {issue.severity}
                      </span>
                    </td>
                    <td>
                      <select
                        aria-label={`Status for ${issue.title}`}
                        className="inline-select"
                        value={issue.status}
                        disabled={busyId === issue.id}
                        onChange={(e) => handleStatusChange(issue.id, e.target.value)}
                      >
                        {STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <span className="table-subtext">
                        {issue.resolutionNotes || '—'}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="secondary-button compact-button"
                          onClick={() => {
                            setShowCreateForm(false);
                            setConfirmDeleteId(null);
                            setEditingIssue(issue);
                          }}
                        >
                          {isAdmin ? 'Edit' : 'Resolve'}
                        </button>
                        {isAdmin &&
                          (confirmDeleteId === issue.id ? (
                            <span className="confirm-group">
                              <button
                                type="button"
                                className="danger-button compact-button"
                                disabled={busyId === issue.id}
                                onClick={() => handleDeleteIssue(issue.id)}
                              >
                                {busyId === issue.id ? 'Deleting...' : 'Confirm delete'}
                              </button>
                              <button
                                type="button"
                                className="secondary-button compact-button"
                                disabled={busyId === issue.id}
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="danger-outline-button compact-button"
                              onClick={() => setConfirmDeleteId(issue.id)}
                            >
                              Delete
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
