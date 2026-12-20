import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import ProjectForm from '../components/ProjectForm';
import { useAuth } from '../context/AuthContext';
import { issuesApi, projectsApi, tasksApi } from '../services/api';

function formatDate(isoString) {
  if (!isoString) return 'Not set';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Not set';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function ProjectDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === 'Admin';

  const [project, setProject] = useState(null);
  const [developers, setDevelopers] = useState([]);
  const [projectTasks, setProjectTasks] = useState([]);
  const [projectIssues, setProjectIssues] = useState([]);
  const [selectedDeveloperId, setSelectedDeveloperId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  useEffect(() => {
    let active = true;

    async function fetchProjectDetails() {
      try {
        const [projectData, tasksData, issuesData] = await Promise.all([
          projectsApi.getById(id),
          tasksApi?.list
            ? tasksApi.list({ projectId: id }).catch(() => ({ tasks: [] }))
            : Promise.resolve({ tasks: [] }),
          issuesApi?.list
            ? issuesApi.list({ projectId: id }).catch(() => ({ issues: [] }))
            : Promise.resolve({ issues: [] }),
        ]);

        if (active) {
          setProject(projectData.project);
          setProjectTasks(tasksData?.tasks || []);
          setProjectIssues(issuesData?.issues || []);
          setError('');
        }

        if (isAdmin) {
          const devData = await projectsApi.listDevelopers();
          if (active) {
            setDevelopers(devData.developers || []);
          }
        }
      } catch (err) {
        if (active) {
          setError(err?.response?.data?.message || 'Failed to load project details.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    fetchProjectDetails();

    return () => {
      active = false;
    };
  }, [id, isAdmin]);

  async function handleUpdate(payload) {
    const data = await projectsApi.update(id, payload);
    setProject(data.project);
    setEditing(false);
    setStatusMessage('Project details updated.');
  }

  async function handleDelete() {
    setBusyAction(true);
    setError('');
    try {
      await projectsApi.remove(id);
      navigate('/projects', { replace: true });
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to delete project.');
      setBusyAction(false);
    }
  }

  async function handleAddMember(event) {
    event.preventDefault();
    if (!selectedDeveloperId) return;

    setBusyAction(true);
    setError('');
    setStatusMessage('');
    try {
      const data = await projectsApi.addMember(id, selectedDeveloperId);
      setProject(data.project);
      setSelectedDeveloperId('');
      setStatusMessage('Developer added to project.');
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to add team member.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleRemoveMember(userId) {
    setBusyAction(true);
    setError('');
    setStatusMessage('');
    try {
      const data = await projectsApi.removeMember(id, userId);
      setProject(data.project);
      setStatusMessage('Developer removed from project.');
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to remove team member.');
    } finally {
      setBusyAction(false);
    }
  }

  const assignedIds = new Set((project?.members || []).map((member) => member.id));
  const availableDevelopers = developers.filter((dev) => !assignedIds.has(dev.id));

  return (
    <div className="workspace-shell">
      <Navbar />

      <main>
        <div className="breadcrumb-row">
          <Link to="/projects">&larr; Back to projects</Link>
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

        {loading ? (
          <section className="panel-card" aria-live="polite">
            <p className="muted-text">Loading project details...</p>
          </section>
        ) : !project ? (
          <section className="panel-card">
            <h1>Project unavailable</h1>
            <p className="muted-text">
              This project could not be loaded or you do not have permission to view it.
            </p>
          </section>
        ) : (
          <div className="details-stack">
            <section className="panel-card">
              <div className="page-header">
                <div>
                  <h1>{project.name}</h1>
                  <p className="muted-text">
                    {project.description || 'No description provided.'}
                  </p>
                </div>

                {isAdmin && (
                  <div className="row-actions">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => {
                        setConfirmDelete(false);
                        setEditing((prev) => !prev);
                      }}
                    >
                      {editing ? 'Close edit' : 'Edit project'}
                    </button>
                    {confirmDelete ? (
                      <span className="confirm-group">
                        <button
                          type="button"
                          className="danger-button"
                          disabled={busyAction}
                          onClick={handleDelete}
                        >
                          {busyAction ? 'Deleting...' : 'Confirm delete'}
                        </button>
                        <button
                          type="button"
                          className="secondary-button"
                          disabled={busyAction}
                          onClick={() => setConfirmDelete(false)}
                        >
                          Cancel
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="danger-outline-button"
                        onClick={() => setConfirmDelete(true)}
                      >
                        Delete project
                      </button>
                    )}
                  </div>
                )}
              </div>

              <dl className="meta-grid">
                <div>
                  <dt>Start date</dt>
                  <dd>{formatDate(project.startDate)}</dd>
                </div>
                <div>
                  <dt>Deadline</dt>
                  <dd>{formatDate(project.deadline)}</dd>
                </div>
                <div>
                  <dt>Created by</dt>
                  <dd>{project.createdBy?.name || 'Admin'}</dd>
                </div>
                <div>
                  <dt>Progress</dt>
                  <dd>
                    <div className="progress-cell">
                      <progress
                        value={project.progress}
                        max={100}
                        aria-label="Project progress"
                      />
                      <span>
                        {project.progress}% ({project.completedTasks || 0}/{project.totalTasks || 0} tasks)
                      </span>
                    </div>
                  </dd>
                </div>
              </dl>
            </section>

            {isAdmin && editing && (
              <ProjectForm
                key={project.id}
                initialData={project}
                onSubmit={handleUpdate}
                onCancel={() => setEditing(false)}
                submitLabel="Save changes"
              />
            )}

            <section className="panel-card">
              <h2 className="panel-title">Team members ({project.members?.length || 0})</h2>

              {isAdmin && (
                <form className="member-form" onSubmit={handleAddMember}>
                  <div className="form-field member-select-field">
                    <label htmlFor="developer-select">Add developer</label>
                    <select
                      id="developer-select"
                      value={selectedDeveloperId}
                      onChange={(e) => setSelectedDeveloperId(e.target.value)}
                      disabled={busyAction || availableDevelopers.length === 0}
                    >
                      <option value="">
                        {availableDevelopers.length === 0
                          ? 'No available developers to add'
                          : 'Select a developer...'}
                      </option>
                      {availableDevelopers.map((dev) => (
                        <option key={dev.id} value={dev.id}>
                          {dev.name} ({dev.email})
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="primary-button inline-button"
                    disabled={busyAction || !selectedDeveloperId}
                  >
                    Add member
                  </button>
                </form>
              )}

              {!project.members || project.members.length === 0 ? (
                <p className="muted-text">No developers assigned to this project yet.</p>
              ) : (
                <ul className="member-list">
                  {project.members.map((member) => (
                    <li key={member.id} className="member-item">
                      <div>
                        <strong>{member.name}</strong>
                        <span className="muted-text"> — {member.email}</span>
                      </div>
                      {isAdmin && (
                        <button
                          type="button"
                          className="danger-outline-button compact-button"
                          disabled={busyAction}
                          onClick={() => handleRemoveMember(member.id)}
                        >
                          Remove
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <div className="dashboard-columns">
              <section className="panel-card" aria-label="Project tasks">
                <div className="section-header-inline">
                  <h2 className="panel-title">Tasks ({projectTasks.length})</h2>
                  <Link to="/tasks" className="secondary-link">
                    Manage tasks
                  </Link>
                </div>
                {projectTasks.length === 0 ? (
                  <p className="muted-text">No tasks created for this project yet.</p>
                ) : (
                  <ul className="member-list">
                    {projectTasks.map((task) => (
                      <li key={task.id} className="member-item">
                        <div>
                          <strong>{task.title}</strong>
                          <span className="muted-text">
                            {' '}
                            — {task.assignee ? task.assignee.name : 'Unassigned'}
                          </span>
                        </div>
                        <div className="row-actions">
                          <span className={`priority-pill priority-${task.priority.toLowerCase()}`}>
                            {task.priority}
                          </span>
                          <span className="role-pill">{task.status}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="panel-card" aria-label="Project bugs">
                <div className="section-header-inline">
                  <h2 className="panel-title">Bugs ({projectIssues.length})</h2>
                  <Link to="/issues" className="secondary-link">
                    Open bug tracker
                  </Link>
                </div>
                {projectIssues.length === 0 ? (
                  <p className="muted-text">No bugs reported for this project yet.</p>
                ) : (
                  <ul className="member-list">
                    {projectIssues.map((issue) => (
                      <li key={issue.id} className="member-item">
                        <div>
                          <strong>{issue.title}</strong>
                          <span className="muted-text">
                            {' '}
                            — {issue.assignee ? issue.assignee.name : 'Unassigned'}
                          </span>
                        </div>
                        <div className="row-actions">
                          <span className={`priority-pill severity-${issue.severity.toLowerCase()}`}>
                            {issue.severity}
                          </span>
                          <span className="role-pill">{issue.status}</span>
                        </div>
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
