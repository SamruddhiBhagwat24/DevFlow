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

function renderWithRouter(initialEntries = ['/']) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={initialEntries}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('Phase 1 Frontend Authentication', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
    projectsApi.list.mockResolvedValue({ success: true, projects: [] });
  });

  afterEach(() => {
    cleanup();
  });

  it('1. Login page loads', () => {
    renderWithRouter(['/login']);
    expect(screen.getByRole('heading', { name: /sign in to your workspace/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
  });

  it('2. Registration page loads', () => {
    renderWithRouter(['/register']);
    expect(screen.getByRole('heading', { name: /create your account/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/full name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
  });

  it('3. Successful authentication updates application state and opens protected workspace', async () => {
    authApi.login.mockResolvedValueOnce({
      success: true,
      token: 'mock-jwt-token',
      user: { id: '1', name: 'Alex Rivera', email: 'alex@devflow.io', role: 'Developer' },
    });

    renderWithRouter(['/login']);

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'alex@devflow.io' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'Secret123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /^projects$/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/alex rivera/i)).toBeInTheDocument();
    expect(window.localStorage.getItem('devflow_auth_token')).toBe('mock-jwt-token');
  });

  it('4. Invalid credentials display an appropriate error message', async () => {
    authApi.login.mockRejectedValueOnce({
      response: { data: { message: 'Invalid email or password' } },
    });

    renderWithRouter(['/login']);

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'alex@devflow.io' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'WrongPassword' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/invalid email or password/i);
    });
  });

  it('5. Protected routes reject unauthenticated users', () => {
    renderWithRouter(['/']);
    expect(screen.getByRole('heading', { name: /sign in to your workspace/i })).toBeInTheDocument();
  });

  it('6. Logout clears authentication state and redirects to login', async () => {
    window.localStorage.setItem('devflow_auth_token', 'existing-token');
    authApi.getMe.mockResolvedValueOnce({
      success: true,
      user: { id: '1', name: 'Alex Rivera', email: 'alex@devflow.io', role: 'Developer' },
    });
    authApi.logout.mockResolvedValueOnce({ success: true });

    renderWithRouter(['/']);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /^projects$/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /log out/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sign in to your workspace/i })).toBeInTheDocument();
    });
    expect(window.localStorage.getItem('devflow_auth_token')).toBeNull();
  });
});
