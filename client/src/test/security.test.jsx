import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { AuthProvider } from '../context/AuthContext';
import { authApi } from '../services/api';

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
  };
});

function renderAt(path) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('Phase 7 Frontend Security & Validation', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.resetAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('1. clears expired token and redirects to /login when /auth/me fails', async () => {
    window.localStorage.setItem('devflow_auth_token', 'expired-token');
    authApi.getMe.mockRejectedValueOnce({
      response: { status: 401, data: { message: 'Token expired' } },
    });

    renderAt('/dashboard');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sign in to your workspace/i })).toBeInTheDocument();
    });
    expect(window.localStorage.getItem('devflow_auth_token')).toBeNull();
  });

  it('2. protects all authenticated routes from unauthenticated access', () => {
    for (const path of ['/dashboard', '/projects', '/tasks', '/issues']) {
      renderAt(path);
      expect(
        screen.getByRole('heading', { name: /sign in to your workspace/i })
      ).toBeInTheDocument();
      cleanup();
    }
  });

  it('3. displays accessible validation errors on RegisterPage for invalid inputs', async () => {
    renderAt('/register');

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'A' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /full name must be at least 2 characters/i
    );

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Alex' } });
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'bad' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /please enter a valid email address/i
    );

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'alex@devflow.io' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: '123' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /password must be at least 6 characters/i
    );
  });
});
