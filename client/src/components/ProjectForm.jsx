import { useId, useState } from 'react';

function toDateInputValue(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

export default function ProjectForm({
  initialData = null,
  onSubmit,
  onCancel,
  submitLabel = 'Save project',
}) {
  const headingId = useId();
  const [name, setName] = useState(initialData?.name || '');
  const [description, setDescription] = useState(initialData?.description || '');
  const [startDate, setStartDate] = useState(() => toDateInputValue(initialData?.startDate));
  const [deadline, setDeadline] = useState(() => toDateInputValue(initialData?.deadline));
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError('Project name must be at least 2 characters.');
      return;
    }

    if (startDate && deadline && new Date(deadline) < new Date(startDate)) {
      setError('Deadline cannot be earlier than start date.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        name: trimmedName,
        description: description.trim(),
        startDate: startDate || null,
        deadline: deadline || null,
      });
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Unable to save project.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="panel-card" aria-labelledby={headingId}>
      <h2 id={headingId} className="panel-title">
        {initialData ? 'Edit project' : 'Create new project'}
      </h2>

      {error && (
        <div className="form-alert" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate aria-labelledby={headingId}>
        <div className="form-field">
          <label htmlFor="project-name">Project name</label>
          <input
            id="project-name"
            name="name"
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError('');
            }}
            placeholder="e.g. Customer Portal v2"
          />
        </div>

        <div className="form-field">
          <label htmlFor="project-description">Description</label>
          <textarea
            id="project-description"
            name="description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief summary of project goals and scope"
          />
        </div>

        <div className="form-row">
          <div className="form-field">
            <label htmlFor="project-start-date">Start date</label>
            <input
              id="project-start-date"
              name="startDate"
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (error) setError('');
              }}
            />
          </div>

          <div className="form-field">
            <label htmlFor="project-deadline">Deadline</label>
            <input
              id="project-deadline"
              name="deadline"
              type="date"
              value={deadline}
              onChange={(e) => {
                setDeadline(e.target.value);
                if (error) setError('');
              }}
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
