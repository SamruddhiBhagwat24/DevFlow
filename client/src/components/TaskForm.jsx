import { useId, useState } from 'react';

const PRIORITIES = ['Low', 'Medium', 'High'];
const STATUSES = ['To Do', 'In Progress', 'Done'];

function toDateInputValue(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

export default function TaskForm({
  projects = [],
  initialData = null,
  defaultProjectId = '',
  onSubmit,
  onCancel,
  submitLabel = 'Save task',
}) {
  const headingId = useId();
  const [title, setTitle] = useState(initialData?.title || '');
  const [description, setDescription] = useState(initialData?.description || '');
  const [projectId, setProjectId] = useState(
    initialData?.project?.id || defaultProjectId || projects[0]?.id || ''
  );
  const [assigneeId, setAssigneeId] = useState(initialData?.assignee?.id || '');
  const [priority, setPriority] = useState(initialData?.priority || 'Medium');
  const [status, setStatus] = useState(initialData?.status || 'To Do');
  const [dueDate, setDueDate] = useState(() => toDateInputValue(initialData?.dueDate));
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectedProject = projects.find((p) => p.id === projectId);
  const assignableMembers = selectedProject?.members || [];

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 2) {
      setError('Task title must be at least 2 characters.');
      return;
    }

    if (!initialData && !projectId) {
      setError('Please select a project.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: trimmedTitle,
        description: description.trim(),
        assigneeId: assigneeId || null,
        priority,
        status,
        dueDate: dueDate || null,
      };
      if (!initialData) {
        payload.projectId = projectId;
      }
      await onSubmit(payload);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Unable to save task.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="panel-card" aria-labelledby={headingId}>
      <h2 id={headingId} className="panel-title">
        {initialData ? 'Edit task' : 'Create new task'}
      </h2>

      {error && (
        <div className="form-alert" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate aria-labelledby={headingId}>
        <div className="form-field">
          <label htmlFor="task-title">Task title</label>
          <input
            id="task-title"
            name="title"
            type="text"
            required
            minLength={2}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError('');
            }}
            placeholder="e.g. Implement JWT refresh guard"
          />
        </div>

        <div className="form-field">
          <label htmlFor="task-description">Description</label>
          <textarea
            id="task-description"
            name="description"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Acceptance criteria or implementation notes"
          />
        </div>

        <div className="form-row">
          <div className="form-field">
            <label htmlFor="task-project">Project</label>
            <select
              id="task-project"
              name="projectId"
              value={projectId}
              disabled={Boolean(initialData)}
              onChange={(e) => {
                setProjectId(e.target.value);
                setAssigneeId('');
              }}
            >
              {projects.length === 0 ? (
                <option value="">No projects available</option>
              ) : (
                projects.map((proj) => (
                  <option key={proj.id} value={proj.id}>
                    {proj.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="task-assignee">Assignee</label>
            <select
              id="task-assignee"
              name="assigneeId"
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
            >
              <option value="">Unassigned</option>
              {assignableMembers.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name} ({member.email})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-row">
          <div className="form-field">
            <label htmlFor="task-priority">Priority</label>
            <select
              id="task-priority"
              name="priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="task-status">Status</label>
            <select
              id="task-status"
              name="status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="task-due-date">Due date</label>
            <input
              id="task-due-date"
              name="dueDate"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
        </div>

        <div className="form-actions">
          <button type="submit" className="primary-button inline-button" disabled={submitting}>
            {submitting ? 'Saving...' : submitLabel}
          </button>
          {onCancel && (
            <button
              type="button"
              className="secondary-button"
              onClick={onCancel}
              disabled={submitting}
            >
              Cancel
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
