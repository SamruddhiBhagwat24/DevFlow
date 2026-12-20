import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { AuthProvider } from '../context/AuthContext';
import { authApi, issuesApi, projectsApi } from '../services/api';

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    authApi: {
      register: vi.fn(),
      login: vi.fn(),
      getMe: vi.fn(),
      logout: vi.fn(),
    },
    projectsApi: {
      list: vi.fn(),
      getById: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
      listDevelopers: vi.fn(),
      addMember: vi.fn(),
      removeMember: vi.fn(),
    },
    tasksApi: {
      list: vi.fn(),
      getById: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
    },
    issuesApi: {
      list: vi.fn(),
      getById: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
    },
  };
});

const adminUser = {
  id: 'admin-1',
  name: 'Admin Manager',
  email: 'admin@devflow.io',
  role: 'Admin',
};

const developerUser = {
  id: 'dev-1',
  name: 'Sam Developer',
  email: 'sam@devflow.io',
  role: 'Developer',
};

const developerTwo = {
  id: 'dev-2',
  name: 'Taylor Engineer',
  email: 'taylor@devflow.io',
  role: 'Developer',
};

const sampleProject = {
  id: 'proj-1',
  name: 'Alpha API',
  members: [developerUser],
  progress: 0,
};

const secondProject = {
  id: 'proj-2',
  name: 'Beta Portal',
  members: [developerTwo],
  progress: 0,
};

const sampleIssue = {
  id: 'issue-1',
  title: 'Auth token expiry crash',
  description: '401 response not handled cleanly',
  project: { id: 'proj-1', name: 'Alpha API' },
  assignee: developerUser,
  severity: 'Critical',
  status: 'Open',
  resolutionNotes: '',
};

function renderIssues(user) {
  window.localStorage.setItem('devflow_auth_token', 'valid-token');
  authApi.getMe.mockResolvedValueOnce({ success: true, user });

  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/issues']}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('Phase 4 Frontend Bug Tracker', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.resetAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('1. loads bug tracker list with severity, status, and assignee', async () => {
    issuesApi.list.mockResolvedValueOnce({ success: true, issues: [sampleIssue] });
    projectsApi.list.mockResolvedValueOnce({ success: true, projects: [sampleProject] });

    renderIssues(adminUser);

    await waitFor(() => {
      expect(screen.getByText('Auth token expiry crash')).toBeInTheDocument();
    });
    expect(screen.getByText('Sam Developer')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Open')).toBeInTheDocument();
  });

  it('2. allows Admin to report, resolve, and delete a bug', async () => {
    issuesApi.list.mockResolvedValueOnce({ success: true, issues: [] });
    projectsApi.list.mockResolvedValueOnce({ success: true, projects: [sampleProject] });
    issuesApi.create.mockResolvedValueOnce({ success: true, issue: sampleIssue });
    issuesApi.update.mockResolvedValueOnce({
      success: true,
      issue: {
        ...sampleIssue,
        status: 'Resolved',
        resolutionNotes: 'Added interceptor retry guard.',
      },
    });
    issuesApi.remove.mockResolvedValueOnce({ success: true });

    renderIssues(adminUser);

    await waitFor(() => {
      expect(screen.getByText(/no bugs found/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /report bug/i }));
    const createForm = screen
      .getByRole('heading', { name: /report a bug/i })
      .closest('section');
    fireEvent.change(within(createForm).getByLabelText(/bug title/i), {
      target: { value: 'Auth token expiry crash' },
    });
    fireEvent.change(within(createForm).getByLabelText(/severity/i), {
      target: { value: 'Critical' },
    });
    fireEvent.click(within(createForm).getByRole('button', { name: /submit bug/i }));

    await waitFor(() => {
      expect(screen.getByText('Auth token expiry crash')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
    const editForm = screen
      .getByRole('heading', { name: /update bug/i })
      .closest('section');
    fireEvent.change(within(editForm).getByLabelText(/^status$/i), {
      target: { value: 'Resolved' },
    });
    fireEvent.change(within(editForm).getByLabelText(/resolution notes/i), {
      target: { value: 'Added interceptor retry guard.' },
    });
    fireEvent.click(within(editForm).getByRole('button', { name: /save update/i }));

    await waitFor(() => {
      expect(screen.getByText('Added interceptor retry guard.')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));

    await waitFor(() => {
      expect(screen.queryByText('Auth token expiry crash')).not.toBeInTheDocument();
    });
  });

  it('3. allows Developer to resolve a bug with notes while hiding Delete and Assign controls', async () => {
    issuesApi.list.mockResolvedValueOnce({ success: true, issues: [sampleIssue] });
    projectsApi.list.mockResolvedValueOnce({ success: true, projects: [sampleProject] });
    issuesApi.update.mockResolvedValueOnce({
      success: true,
      issue: {
        ...sampleIssue,
        status: 'Resolved',
        resolutionNotes: 'Fixed by developer.',
      },
    });

    renderIssues(developerUser);

    await waitFor(() => {
      expect(screen.getByText('Auth token expiry crash')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /^delete$/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^resolve$/i }));
    const devEditForm = screen
      .getByRole('heading', { name: /update bug/i })
      .closest('section');
    expect(within(devEditForm).queryByLabelText(/assign developer/i)).not.toBeInTheDocument();

    fireEvent.change(within(devEditForm).getByLabelText(/^status$/i), {
      target: { value: 'Resolved' },
    });
    fireEvent.change(within(devEditForm).getByLabelText(/resolution notes/i), {
      target: { value: 'Fixed by developer.' },
    });
    fireEvent.click(within(devEditForm).getByRole('button', { name: /save update/i }));

    await waitFor(() => {
      expect(issuesApi.update).toHaveBeenCalledWith('issue-1', {
        status: 'Resolved',
        resolutionNotes: 'Fixed by developer.',
      });
    });
  });

  it('4. allows Admin to assign a Developer during bug creation and refreshes developers when project changes', async () => {
    issuesApi.list.mockResolvedValueOnce({ success: true, issues: [] });
    projectsApi.list.mockResolvedValueOnce({
      success: true,
      projects: [sampleProject, secondProject],
    });
    issuesApi.create.mockResolvedValueOnce({
      success: true,
      issue: {
        ...sampleIssue,
        project: { id: 'proj-2', name: 'Beta Portal' },
        assignee: developerTwo,
      },
    });

    renderIssues(adminUser);

    await waitFor(() => {
      expect(screen.getByText(/no bugs found/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /report bug/i }));
    const createForm = screen
      .getByRole('heading', { name: /report a bug/i })
      .closest('section');

    // Initially shows members of Alpha API (proj-1)
    expect(
      within(createForm).getByRole('option', { name: /sam developer/i })
    ).toBeInTheDocument();
    expect(
      within(createForm).queryByRole('option', { name: /taylor engineer/i })
    ).not.toBeInTheDocument();

    // Switch project to Beta Portal (proj-2) -> developer dropdown refreshes
    fireEvent.change(within(createForm).getByLabelText(/^project$/i), {
      target: { value: 'proj-2' },
    });

    expect(
      within(createForm).getByRole('option', { name: /taylor engineer/i })
    ).toBeInTheDocument();
    expect(
      within(createForm).queryByRole('option', { name: /sam developer/i })
    ).not.toBeInTheDocument();

    fireEvent.change(within(createForm).getByLabelText(/bug title/i), {
      target: { value: 'Auth token expiry crash' },
    });
    fireEvent.change(within(createForm).getByLabelText(/assign developer/i), {
      target: { value: 'dev-2' },
    });
    fireEvent.click(within(createForm).getByRole('button', { name: /submit bug/i }));

    await waitFor(() => {
      expect(issuesApi.create).toHaveBeenCalledWith({
        title: 'Auth token expiry crash',
        description: '',
        severity: 'Medium',
        status: 'Open',
        resolutionNotes: '',
        assigneeId: 'dev-2',
        projectId: 'proj-2',
      });
    });

    expect(screen.getByText('Taylor Engineer')).toBeInTheDocument();

    // Verify selected assignee appears when editing the bug
    fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
    const editForm = screen
      .getByRole('heading', { name: /update bug/i })
      .closest('section');
    expect(within(editForm).getByLabelText(/assign developer/i)).toHaveValue('dev-2');
  });
});
