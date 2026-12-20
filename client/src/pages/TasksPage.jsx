import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import TaskForm from '../components/TaskForm';
import { useAuth } from '../context/AuthContext';
import { projectsApi, tasksApi } from '../services/api';

const PRIORITIES = ['Low', 'Medium', 'High'];
const STATUSES = ['To Do', 'In Progress', 'Done'];

function formatDate(isoString) {
  if (!isoString) return 'No due date';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'No due date';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function TasksPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Admin';

  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    let active = true;

    async function loadInitialData() {
      try {
        const [tasksData, projectsData] = await Promise.all([
          tasksApi.list({
            search,
            projectId: projectFilter,
            status: statusFilter,
            priority: priorityFilter,
          }),
          projectsApi.list(),
        ]);

        if (active) {
          setTasks(tasksData.tasks || []);
          setProjects(projectsData.projects || []);
          setError('');
        }
      } catch (err) {
        if (active) {
          setError(err?.response?.data?.message || 'Failed to load tasks.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadInitialData();

    return () => {
      active = false;
    };
  }, [search, projectFilter, statusFilter, priorityFilter]);

  async function handleCreateTask(payload) {
    const data = await tasksApi.create(payload);
    setTasks((prev) => [data.task, ...prev]);
    setShowCreateForm(false);
    setStatusMessage(`Task "${data.task.title}" created.`);
  }

  async function handleUpdateTask(payload) {
    const data = await tasksApi.update(editingTask.id, payload);
    setTasks((prev) =>
      prev.map((item) => (item.id === data.task.id ? data.task : item))
    );
    setEditingTask(null);
    setStatusMessage(`Task "${data.task.title}" updated.`);
  }

  async function handleStatusChange(taskId, nextStatus) {
    setBusyId(taskId);
    setError('');
    setStatusMessage('');
    try {
      const data = await tasksApi.update(taskId, { status: nextStatus });
      setTasks((prev) =>
        prev.map((item) => (item.id === data.task.id ? data.task : item))
      );
      setStatusMessage(`Task status updated to "${nextStatus}".`);
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to update task status.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteTask(taskId) {
    setBusyId(taskId);
    setError('');
    try {
      await tasksApi.remove(taskId);
      setTasks((prev) => prev.filter((item) => item.id !== taskId));
      setConfirmDeleteId(null);
      setStatusMessage('Task deleted.');
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to delete task.');
    } finally {
      setBusyId(null);
    }
  }

  function handleResetFilters() {
    setSearch('');
    setProjectFilter('');
    setStatusFilter('');
    setPriorityFilter('');
  }

  return (
    <div className="workspace-shell">
      <Navbar />

      <main>
        <div className="page-header">
          <div>
            <h1>Tasks</h1>
            <p className="muted-text">
              {isAdmin
                ? 'Create, assign, prioritize, and track tasks across projects.'
                : 'View and update status on tasks in your assigned projects.'}
            </p>
          </div>

          {isAdmin && (
            <button
              type="button"
              className="primary-button inline-button"
              disabled={projects.length === 0}
              onClick={() => {
                setEditingTask(null);
                setShowCreateForm((prev) => !prev);
                setStatusMessage('');
              }}
            >
              {showCreateForm ? 'Close form' : 'New task'}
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
            <TaskForm
              projects={projects}
              onSubmit={handleCreateTask}
              onCancel={() => setShowCreateForm(false)}
              submitLabel="Create task"
            />
          </div>
        )}

        {isAdmin && editingTask && (
          <div className="section-spacer">
            <TaskForm
              key={editingTask.id}
              projects={projects}
              initialData={editingTask}
              onSubmit={handleUpdateTask}
              onCancel={() => setEditingTask(null)}
              submitLabel="Update task"
            />
          </div>
        )}

        <section role="search" aria-label="Filter tasks" className="panel-card section-spacer">
          <form
            className="filter-bar"
            onSubmit={(e) => e.preventDefault()}
            aria-label="Filter and search tasks"
          >
            <div className="form-field filter-search">
              <label htmlFor="task-search">Search tasks</label>
              <input
                id="task-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by title or description..."
              />
            </div>

            <div className="form-field">
              <label htmlFor="filter-project">Project</label>
              <select
                id="filter-project"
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
              <label htmlFor="filter-status">Status</label>
              <select
                id="filter-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">All statuses</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="filter-priority">Priority</label>
              <select
                id="filter-priority"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
              >
                <option value="">All priorities</option>
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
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
            <p className="muted-text">Loading tasks...</p>
          </section>
        ) : tasks.length === 0 ? (
          <section className="panel-card">
            <h2>No tasks found</h2>
            <p className="muted-text">
              {isAdmin
                ? 'Create a task or adjust your search and filter criteria.'
                : 'No tasks match your filters in your assigned projects.'}
            </p>
          </section>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-label="Tasks list"
            className="table-wrapper"
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Project</th>
                  <th>Assignee</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Due date</th>
                  {isAdmin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {tasks.map((task) => (
                  <tr key={task.id}>
                    <th>
                      <span>{task.title}</span>
                      {task.description && (
                        <p className="table-subtext">{task.description}</p>
                      )}
                    </th>
                    <td>
                      {task.project ? (
                        <Link to={`/projects/${task.project.id}`}>
                          {task.project.name}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{task.assignee ? task.assignee.name : 'Unassigned'}</td>
                    <td>
                      <span className={`priority-pill priority-${task.priority.toLowerCase()}`}>
                        {task.priority}
                      </span>
                    </td>
                    <td>
                      <select
                        aria-label={`Status for ${task.title}`}
                        className="inline-select"
                        value={task.status}
                        disabled={busyId === task.id}
                        onChange={(e) => handleStatusChange(task.id, e.target.value)}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{formatDate(task.dueDate)}</td>
                    {isAdmin && (
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="secondary-button compact-button"
                            onClick={() => {
                              setShowCreateForm(false);
                              setConfirmDeleteId(null);
                              setEditingTask(task);
                            }}
                          >
                            Edit
                          </button>
                          {confirmDeleteId === task.id ? (
                            <span className="confirm-group">
                              <button
                                type="button"
                                className="danger-button compact-button"
                                disabled={busyId === task.id}
                                onClick={() => handleDeleteTask(task.id)}
                              >
                                {busyId === task.id ? 'Deleting...' : 'Confirm delete'}
                              </button>
                              <button
                                type="button"
                                className="secondary-button compact-button"
                                disabled={busyId === task.id}
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="danger-outline-button compact-button"
                              onClick={() => setConfirmDeleteId(task.id)}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    )}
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
