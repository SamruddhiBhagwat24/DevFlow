import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { AuthProvider } from '../context/AuthContext';
import { authApi, projectsApi, tasksApi } from '../services/api';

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
  members: [developerUser],
  progress: 0,
};

const sampleTask = {
  id: 'task-1',
  title: 'Implement Task API',
  description: 'Build CRUD endpoints',
  project: { id: 'proj-1', name: 'Alpha API' },
  assignee: developerUser,
  priority: 'High',
  status: 'To Do',
  dueDate: '2027-02-01T00:00:00.000Z',
};

function renderTasks(user) {
  window.localStorage.setItem('devflow_auth_token', 'valid-token');
  authApi.getMe.mockResolvedValueOnce({ success: true, user });

  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/tasks']}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('Phase 3 Frontend Task Management', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.resetAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('1. loads tasks list with priority, status, and assignee', async () => {
    tasksApi.list.mockResolvedValueOnce({ success: true, tasks: [sampleTask] });
    projectsApi.list.mockResolvedValueOnce({ success: true, projects: [sampleProject] });

    renderTasks(adminUser);

    await waitFor(() => {
      expect(screen.getByText('Implement Task API')).toBeInTheDocument();
    });
    expect(screen.getByText('Sam Developer')).toBeInTheDocument();
    expect(screen.getByDisplayValue('To Do')).toBeInTheDocument();
  });

  it('2. allows Admin to create, update status, and delete a task', async () => {
    tasksApi.list.mockResolvedValueOnce({ success: true, tasks: [] });
    projectsApi.list.mockResolvedValueOnce({ success: true, projects: [sampleProject] });
    tasksApi.create.mockResolvedValueOnce({ success: true, task: sampleTask });
    tasksApi.update.mockResolvedValueOnce({
      success: true,
      task: { ...sampleTask, status: 'Done' },
    });
    tasksApi.remove.mockResolvedValueOnce({ success: true });

    renderTasks(adminUser);

    await waitFor(() => {
      expect(screen.getByText(/no tasks found/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /new task/i }));
    fireEvent.change(screen.getByLabelText(/task title/i), {
      target: { value: 'Implement Task API' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create task/i }));

    await waitFor(() => {
      expect(screen.getByText('Implement Task API')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/status for implement task api/i), {
      target: { value: 'Done' },
    });

    await waitFor(() => {
      expect(tasksApi.update).toHaveBeenCalledWith('task-1', { status: 'Done' });
    });

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));

    await waitFor(() => {
      expect(screen.queryByText('Implement Task API')).not.toBeInTheDocument();
    });
  });

  it('3. triggers search and filter queries', async () => {
    tasksApi.list.mockResolvedValue({ success: true, tasks: [sampleTask] });
    projectsApi.list.mockResolvedValue({ success: true, projects: [sampleProject] });

    renderTasks(adminUser);

    await waitFor(() => {
      expect(screen.getByText('Implement Task API')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/status$/i), {
      target: { value: 'In Progress' },
    });

    await waitFor(() => {
      expect(tasksApi.list).toHaveBeenLastCalledWith({
        search: '',
        projectId: '',
        status: 'In Progress',
        priority: '',
      });
    });
  });

  it('4. hides Admin-only task actions from Developer users', async () => {
    tasksApi.list.mockResolvedValueOnce({ success: true, tasks: [sampleTask] });
    projectsApi.list.mockResolvedValueOnce({ success: true, projects: [sampleProject] });

    renderTasks(developerUser);

    await waitFor(() => {
      expect(screen.getByText('Implement Task API')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /new task/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^edit$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^delete$/i })).not.toBeInTheDocument();
  });
});
