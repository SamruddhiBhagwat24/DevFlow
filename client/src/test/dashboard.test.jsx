import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { AuthProvider } from '../context/AuthContext';
import { authApi, dashboardApi } from '../services/api';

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

function renderDashboard(user) {
  window.localStorage.setItem('devflow_auth_token', 'valid-token');
  authApi.getMe.mockResolvedValueOnce({ success: true, user });

  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/dashboard']}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('Phase 5 Frontend Dashboard & Analytics', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.resetAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('1. renders loading state then KPI cards, completion chart, and recent activity', async () => {
    let resolveStats;
    dashboardApi.getStats.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveStats = resolve;
        })
    );

    renderDashboard(adminUser);

    expect(await screen.findByText(/loading dashboard metrics/i)).toBeInTheDocument();

    resolveStats({
      success: true,
      summary: {
        totalProjects: 3,
        totalTasks: 10,
        completedTasks: 6,
        pendingTasks: 4,
        overdueTasks: 1,
        openBugs: 2,
      },
      projectCompletion: [
        {
          id: 'proj-1',
          name: 'Alpha API',
          totalTasks: 4,
          completedTasks: 3,
          progress: 75,
        },
      ],
      recentActivities: [
        {
          id: 'task-1',
          type: 'task',
          action: 'Task Done',
          title: 'Deploy Auth',
          projectName: 'Alpha API',
          timestamp: '2026-12-19T12:00:00.000Z',
        },
      ],
    });

    await waitFor(() => {
      expect(screen.getByText('Alpha API')).toBeInTheDocument();
    });
    expect(screen.getByText('3/4 tasks (75%)')).toBeInTheDocument();
    expect(screen.getByText('Deploy Auth')).toBeInTheDocument();
    expect(screen.getByText('Total projects').nextSibling).toHaveTextContent('3');
    expect(screen.getByText('Open bugs').nextSibling).toHaveTextContent('2');
  });

  it('2. displays role-scoped subtitle for Developer users', async () => {
    dashboardApi.getStats.mockResolvedValueOnce({
      success: true,
      summary: {
        totalProjects: 1,
        totalTasks: 2,
        completedTasks: 1,
        pendingTasks: 1,
        overdueTasks: 0,
        openBugs: 1,
      },
      projectCompletion: [],
      recentActivities: [],
    });

    renderDashboard(developerUser);

    await waitFor(() => {
      expect(
        screen.getByText(/metrics scoped to your assigned projects/i)
      ).toBeInTheDocument();
    });
  });

  it('3. displays error alert when dashboard API fails', async () => {
    dashboardApi.getStats.mockRejectedValueOnce({
      response: { data: { message: 'Unable to load dashboard stats' } },
    });

    renderDashboard(adminUser);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/unable to load dashboard stats/i);
    });
  });
});
