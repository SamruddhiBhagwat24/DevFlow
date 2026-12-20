import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { AuthProvider } from '../context/AuthContext';
import { authApi, projectsApi } from '../services/api';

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

const sampleProject = {
  id: 'proj-1',
  name: 'Alpha API',
  description: 'Core backend service',
  createdBy: adminUser,
  members: [],
  startDate: '2026-12-20T00:00:00.000Z',
  deadline: '2027-01-10T00:00:00.000Z',
  totalTasks: 0,
  completedTasks: 0,
  progress: 0,
};

function renderWithAuth(user, initialEntries = ['/projects']) {
  window.localStorage.setItem('devflow_auth_token', 'valid-token');
  authApi.getMe.mockResolvedValueOnce({ success: true, user });

  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={initialEntries}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('Phase 2 Frontend Project Management', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.resetAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('1. displays loading state and then renders project list with 0% progress', async () => {
    let resolveList;
    projectsApi.list.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveList = resolve;
        })
    );

    renderWithAuth(adminUser);

    expect(await screen.findByText(/loading projects/i)).toBeInTheDocument();

    resolveList({
      success: true,
      projects: [sampleProject],
    });

    await waitFor(() => {
      expect(screen.getByText('Alpha API')).toBeInTheDocument();
    });
    expect(screen.getByText('0%')).toBeInTheDocument();
  });

  it('2. displays error state when project loading fails', async () => {
    projectsApi.list.mockRejectedValueOnce({
      response: { data: { message: 'Unable to fetch projects' } },
    });

    renderWithAuth(adminUser);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/unable to fetch projects/i);
    });
  });

  it('3. allows Admin to create, edit, and delete a project', async () => {
    projectsApi.list.mockResolvedValueOnce({ success: true, projects: [] });
    projectsApi.create.mockResolvedValueOnce({
      success: true,
      project: sampleProject,
    });
    projectsApi.update.mockResolvedValueOnce({
      success: true,
      project: { ...sampleProject, name: 'Alpha API v2' },
    });
    projectsApi.remove.mockResolvedValueOnce({ success: true });

    renderWithAuth(adminUser);

    await waitFor(() => {
      expect(screen.getByText(/no projects yet/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /new project/i }));
    fireEvent.change(screen.getByLabelText(/project name/i), {
      target: { value: 'Alpha API' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create project/i }));

    await waitFor(() => {
      expect(screen.getByText('Alpha API')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
    fireEvent.change(screen.getByLabelText(/project name/i), {
      target: { value: 'Alpha API v2' },
    });
    fireEvent.click(screen.getByRole('button', { name: /update project/i }));

    await waitFor(() => {
      expect(screen.getByText('Alpha API v2')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));

    await waitFor(() => {
      expect(screen.queryByText('Alpha API v2')).not.toBeInTheDocument();
    });
  });

  it('4. allows Admin to add and remove team members on project details page', async () => {
    projectsApi.getById.mockResolvedValueOnce({
      success: true,
      project: sampleProject,
    });
    projectsApi.listDevelopers.mockResolvedValueOnce({
      success: true,
      developers: [developerUser],
    });
    projectsApi.addMember.mockResolvedValueOnce({
      success: true,
      project: { ...sampleProject, members: [developerUser] },
    });
    projectsApi.removeMember.mockResolvedValueOnce({
      success: true,
      project: { ...sampleProject, members: [] },
    });

    renderWithAuth(adminUser, ['/projects/proj-1']);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Alpha API' })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/add developer/i), {
      target: { value: developerUser.id },
    });
    fireEvent.click(screen.getByRole('button', { name: /add member/i }));

    await waitFor(() => {
      expect(screen.getByText('Sam Developer')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /remove/i }));

    await waitFor(() => {
      expect(screen.queryByText('Sam Developer')).not.toBeInTheDocument();
    });
  });

  it('5. hides Admin-only controls from Developer users', async () => {
    projectsApi.list.mockResolvedValueOnce({
      success: true,
      projects: [{ ...sampleProject, members: [developerUser] }],
    });

    renderWithAuth(developerUser);

    await waitFor(() => {
      expect(screen.getByText('Alpha API')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /new project/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^edit$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^delete$/i })).not.toBeInTheDocument();
  });
});
