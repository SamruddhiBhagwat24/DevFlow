import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { AuthProvider } from '../context/AuthContext';
import {
  authApi,
  dashboardApi,
  issuesApi,
  projectsApi,
  tasksApi,
} from '../services/api';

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
    dashboardApi: {
      getStats: vi.fn(),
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

const project = {
  id: 'proj-1',
  name: 'DevFlow Core',
  description: 'Core platform project',
  createdBy: adminUser,
  members: [developerUser],
  totalTasks: 1,
  completedTasks: 0,
  progress: 0,
};

const relatedTask = {
  id: 'task-1',
  title: 'Wire Dashboard API',
  project: { id: 'proj-1', name: 'DevFlow Core' },
  assignee: developerUser,
  priority: 'High',
  status: 'In Progress',
};

const relatedIssue = {
  id: 'issue-1',
  title: 'Mobile menu alignment',
  project: { id: 'proj-1', name: 'DevFlow Core' },
  assignee: developerUser,
  severity: 'Medium',
  status: 'Open',
  resolutionNotes: '',
};

function renderApp(user, initialEntries = ['/projects']) {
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

describe('Phase 6 Integration & UI Completion', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.resetAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('1. navigates seamlessly across Projects, Project Details (tasks & bugs), Tasks, Bug Tracker, and Dashboard', async () => {
    projectsApi.list.mockResolvedValue({ success: true, projects: [project] });
    projectsApi.getById.mockResolvedValue({ success: true, project });
    projectsApi.listDevelopers.mockResolvedValue({
      success: true,
      developers: [developerUser],
    });
    tasksApi.list.mockResolvedValue({ success: true, tasks: [relatedTask] });
    issuesApi.list.mockResolvedValue({ success: true, issues: [relatedIssue] });
    dashboardApi.getStats.mockResolvedValue({
      success: true,
      summary: {
        totalProjects: 1,
        totalTasks: 1,
        completedTasks: 0,
        pendingTasks: 1,
        overdueTasks: 0,
        openBugs: 1,
      },
      projectCompletion: [
        { id: 'proj-1', name: 'DevFlow Core', totalTasks: 1, completedTasks: 0, progress: 0 },
      ],
      recentActivities: [],
    });

    renderApp(adminUser, ['/projects']);

    await waitFor(() => {
      expect(screen.getByText('DevFlow Core')).toBeInTheDocument();
    });

    // Navigate to Project Details and verify related tasks and bugs load
    fireEvent.click(screen.getByRole('link', { name: 'DevFlow Core' }));
    await waitFor(() => {
      expect(screen.getByText('Wire Dashboard API')).toBeInTheDocument();
    });
    expect(screen.getByText('Mobile menu alignment')).toBeInTheDocument();

    // Navigate to Tasks
    fireEvent.click(screen.getByRole('link', { name: /^tasks$/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /^tasks$/i })).toBeInTheDocument();
    });

    // Navigate to Bug Tracker
    fireEvent.click(screen.getByRole('link', { name: /bug tracker/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /bug tracker/i })).toBeInTheDocument();
    });

    // Navigate to Dashboard
    fireEvent.click(screen.getByRole('link', { name: /^dashboard$/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /^dashboard$/i })).toBeInTheDocument();
    });
  });

  it('2. toggles mobile navigation menu state cleanly', async () => {
    projectsApi.list.mockResolvedValueOnce({ success: true, projects: [] });
    renderApp(developerUser, ['/projects']);

    const toggle = await screen.findByRole('button', { name: /^menu$/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
  });
});
