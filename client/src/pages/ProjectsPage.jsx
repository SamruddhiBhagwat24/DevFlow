import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import ProjectForm from '../components/ProjectForm';
import { useAuth } from '../context/AuthContext';
import { projectsApi } from '../services/api';

function formatDate(isoString) {
  if (!isoString) return 'No deadline';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'No deadline';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function ProjectsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Admin';

  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;

    async function fetchProjects() {
      try {
        const data = await projectsApi.list();
        if (active) {
          setProjects(data.projects || []);
          setError('');
        }
      } catch (err) {
        if (active) {
          setError(err?.response?.data?.message || 'Failed to load projects.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    fetchProjects();

    return () => {
      active = false;
    };
  }, []);

  async function handleCreateProject(payload) {
    const data = await projectsApi.create(payload);
    setProjects((prev) => [data.project, ...prev]);
    setShowCreateForm(false);
    setStatusMessage(`Project "${data.project.name}" created.`);
  }

  async function handleUpdateProject(payload) {
    const data = await projectsApi.update(editingProject.id, payload);
    setProjects((prev) =>
      prev.map((item) => (item.id === data.project.id ? data.project : item))
    );
    setEditingProject(null);
    setStatusMessage(`Project "${data.project.name}" updated.`);
  }

  async function handleDeleteProject(projectId) {
    setDeleting(true);
    setError('');
    try {
      await projectsApi.remove(projectId);
      setProjects((prev) => prev.filter((item) => item.id !== projectId));
      setConfirmDeleteId(null);
      setStatusMessage('Project deleted.');
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to delete project.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="workspace-shell">
      <Navbar />

      <main>
        <div className="page-header">
          <div>
            <h1>Projects</h1>
            <p className="muted-text">
              {isAdmin
                ? 'Create, organize, and assign developers to team projects.'
                : 'Projects you are currently assigned to.'}
            </p>
          </div>

          {isAdmin && (
            <button
              type="button"
              className="primary-button inline-button"
              onClick={() => {
                setEditingProject(null);
                setShowCreateForm((prev) => !prev);
                setStatusMessage('');
              }}
            >
              {showCreateForm ? 'Close form' : 'New project'}
            </button>
          )}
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

        {isAdmin && showCreateForm && (
          <div className="section-spacer">
            <ProjectForm
              onSubmit={handleCreateProject}
              onCancel={() => setShowCreateForm(false)}
              submitLabel="Create project"
            />
          </div>
        )}

        {isAdmin && editingProject && (
          <div className="section-spacer">
            <ProjectForm
              key={editingProject.id}
              initialData={editingProject}
              onSubmit={handleUpdateProject}
              onCancel={() => setEditingProject(null)}
              submitLabel="Update project"
            />
          </div>
        )}

        {loading ? (
          <section className="panel-card" aria-live="polite">
            <p className="muted-text">Loading projects...</p>
          </section>
        ) : projects.length === 0 ? (
          <section className="panel-card">
            <h2>No projects yet</h2>
            <p className="muted-text">
              {isAdmin
                ? 'Create your first project to get started.'
                : 'You have not been assigned to any projects yet.'}
            </p>
          </section>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-label="Projects list"
            className="table-wrapper"
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Members</th>
                  <th>Deadline</th>
                  <th>Progress</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((project) => (
                  <tr key={project.id}>
                    <th>
                      <Link to={`/projects/${project.id}`} className="project-link">
                        {project.name}
                      </Link>
                      {project.description && (
                        <p className="table-subtext">{project.description}</p>
                      )}
                    </th>
                    <td>{project.members?.length || 0}</td>
                    <td>{formatDate(project.deadline)}</td>
                    <td>
                      <div className="progress-cell">
                        <progress
                          value={project.progress}
                          max={100}
                          aria-label={`${project.name} progress`}
                        />
                        <span>{project.progress}%</span>
                      </div>
                    </td>
                    <td>
                      <div className="row-actions">
                        <Link to={`/projects/${project.id}`} className="secondary-link">
                          View
                        </Link>
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              className="secondary-button compact-button"
                              onClick={() => {
                                setShowCreateForm(false);
                                setConfirmDeleteId(null);
                                setEditingProject(project);
                              }}
                            >
                              Edit
                            </button>
                            {confirmDeleteId === project.id ? (
                              <span className="confirm-group">
                                <button
                                  type="button"
                                  className="danger-button compact-button"
                                  disabled={deleting}
                                  onClick={() => handleDeleteProject(project.id)}
                                >
                                  {deleting ? 'Deleting...' : 'Confirm delete'}
                                </button>
                                <button
                                  type="button"
                                  className="secondary-button compact-button"
                                  disabled={deleting}
                                  onClick={() => setConfirmDeleteId(null)}
                                >
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="danger-outline-button compact-button"
                                onClick={() => setConfirmDeleteId(project.id)}
                              >
                                Delete
                              </button>
                            )}
                          </>
                        )}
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
