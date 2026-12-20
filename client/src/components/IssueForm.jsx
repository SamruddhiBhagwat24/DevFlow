import { useId, useState } from 'react';

const SEVERITIES = ['Low', 'Medium', 'High', 'Critical'];
const STATUSES = ['Open', 'In Progress', 'Resolved'];

export default function IssueForm({
  projects = [],
  initialData = null,
  isAdmin = false,
  onSubmit,
  onCancel,
  submitLabel = 'Save bug',
}) {
  const headingId = useId();
  const isDevEditingExisting = Boolean(initialData && !isAdmin);

  const [title, setTitle] = useState(initialData?.title || '');
  const [description, setDescription] = useState(initialData?.description || '');
  const [projectId, setProjectId] = useState(
    initialData?.project?.id || projects[0]?.id || ''
  );
  const [assigneeId, setAssigneeId] = useState(initialData?.assignee?.id || '');
  const [severity, setSeverity] = useState(initialData?.severity || 'Medium');
  const [status, setStatus] = useState(initialData?.status || 'Open');
  const [resolutionNotes, setResolutionNotes] = useState(
    initialData?.resolutionNotes || ''
  );
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const effectiveProjectId = projectId || initialData?.project?.id || projects[0]?.id || '';
  const selectedProject = projects.find((p) => p.id === effectiveProjectId);
  const assignableMembers = (selectedProject?.members || []).filter(
    (member) => !member.role || member.role === 'Developer'
  );

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (!isDevEditingExisting && title.trim().length < 2) {
      setError('Bug title must be at least 2 characters.');
      return;
    }

    if (!initialData && !projectId) {
      setError('Please select a project.');
      return;
    }

    setSubmitting(true);
    try {
      let payload;
      if (isDevEditingExisting) {
        payload = {
          status,
          resolutionNotes: resolutionNotes.trim(),
        };
      } else {
        payload = {
          title: title.trim(),
          description: description.trim(),
          severity,
          status,
          resolutionNotes: resolutionNotes.trim(),
        };
        if (isAdmin) {
          payload.assigneeId = assigneeId || null;
        }
        if (!initialData) {
          payload.projectId = effectiveProjectId;
        }
      }

      await onSubmit(payload);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Unable to save bug.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="panel-card" aria-labelledby={headingId}>
      <h2 id={headingId} className="panel-title">
        {initialData ? 'Update bug' : 'Report a bug'}
      </h2>

      {error && (
        <div className="form-alert" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate aria-labelledby={headingId}>
        <div className="form-field">
          <label htmlFor="issue-title">Bug title</label>
          <input
            id="issue-title"
            name="title"
            type="text"
            required
            minLength={2}
            disabled={isDevEditingExisting}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError('');
            }}
            placeholder="e.g. Login redirect loop on expired token"
          />
        </div>

        <div className="form-field">
          <label htmlFor="issue-description">Description</label>
          <textarea
            id="issue-description"
            name="description"
            rows={2}
            disabled={isDevEditingExisting}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Steps to reproduce and expected behavior"
          />
        </div>

        <div className="form-row">
          <div className="form-field">
            <label htmlFor="issue-project">Project</label>
            <select
              id="issue-project"
              name="projectId"
              value={effectiveProjectId}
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

          {isAdmin && (
            <div className="form-field">
              <label htmlFor="issue-assignee">Assign developer</label>
              <select
                id="issue-assignee"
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
          )}
        </div>

        <div className="form-row">
          <div className="form-field">
            <label htmlFor="issue-severity">Severity</label>
            <select
              id="issue-severity"
              name="severity"
              disabled={isDevEditingExisting}
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
            >
              {SEVERITIES.map((sev) => (
                <option key={sev} value={sev}>
                  {sev}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="issue-status">Status</label>
            <select
              id="issue-status"
              name="status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-field">
          <label htmlFor="issue-resolution-notes">Resolution notes</label>
          <textarea
            id="issue-resolution-notes"
            name="resolutionNotes"
            rows={2}
            value={resolutionNotes}
            onChange={(e) => setResolutionNotes(e.target.value)}
            placeholder="Root cause and fix details when resolving"
          />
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
