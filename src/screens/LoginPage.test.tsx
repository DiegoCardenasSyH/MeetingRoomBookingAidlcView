import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LoginPage } from './LoginPage';
import { AdminLoginPage } from './admin/AdminLoginPage';
import { ToastProvider } from '../components/Toast';
import { SessionProvider } from '../App';
import { logout } from '../domain/session';
import { installFetchMock, jsonResponse, problemResponse } from '../../tests/fetchMock';
import { ADMIN_USER, EMPLOYEE_USER, LOGIN_SUCCESS } from '../../tests/fixtures/api';

function renderLogin(): void {
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/login']}>
        <SessionProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="*" element={<div data-testid="redirected" />} />
          </Routes>
        </SessionProvider>
      </MemoryRouter>
    </ToastProvider>,
  );
}

describe('E1 login (FR1.1-FR1.2)', () => {
  beforeEach(() => {
    logout();
  });

  it('signs in with a single identifier field and redirects to /rooms (FR1.1)', async () => {
    const { calls } = installFetchMock(() => jsonResponse(200, LOGIN_SUCCESS));
    const user = userEvent.setup();
    renderLogin();
    await user.type(screen.getByTestId('login-identifier'), 'EMP-1');
    await user.type(screen.getByTestId('login-password'), 'correct-horse');
    await user.click(screen.getByTestId('login-submit'));
    await waitFor(() => expect(screen.getByTestId('redirected')).toBeInTheDocument());
    const call = calls[0]!;
    expect(call.url).toBe('/api/auth/login');
    expect(JSON.parse(call.body ?? '{}')).toEqual({ employeeId: 'EMP-1', password: 'correct-horse' });
  });

  it('shows the generic 401 toast without distinguishing causes (FR1.2)', async () => {
    installFetchMock(() => problemResponse(401, { title: 'Unauthorized', status: 401, detail: 'Authentication failed' }));
    const user = userEvent.setup();
    renderLogin();
    await user.type(screen.getByTestId('login-identifier'), 'EMP-1');
    await user.type(screen.getByTestId('login-password'), 'wrong');
    await user.click(screen.getByTestId('login-submit'));
    expect(await screen.findByTestId('toast-error')).toHaveTextContent('Invalid credentials');
  });

  it('shows the 429 toast for too many attempts (FR1.2)', async () => {
    installFetchMock(() => problemResponse(429, { title: 'Too Many Requests', status: 429 }));
    const user = userEvent.setup();
    renderLogin();
    await user.type(screen.getByTestId('login-identifier'), 'EMP-1');
    await user.type(screen.getByTestId('login-password'), 'pw');
    await user.click(screen.getByTestId('login-submit'));
    expect(await screen.findByTestId('toast-error')).toHaveTextContent(
      'Too many attempts, try again later',
    );
  });
});

describe('A1 admin login (FR1.1, mockup A1)', () => {
  beforeEach(() => {
    logout();
  });

  it('renders the Admin Sign In heading and redirects to /admin/rooms on success', async () => {
    installFetchMock(() => jsonResponse(200, { ...LOGIN_SUCCESS, user: ADMIN_USER }));
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/admin/login']}>
          <SessionProvider>
            <Routes>
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route path="*" element={<div data-testid="admin-redirected" />} />
            </Routes>
          </SessionProvider>
        </MemoryRouter>
      </ToastProvider>,
    );
    expect(screen.getByTestId('admin-login-heading')).toHaveTextContent('Admin Sign In');
    await user.type(screen.getByTestId('admin-login-identifier'), 'EMP-9');
    await user.type(screen.getByTestId('admin-login-password'), 'pw');
    await user.click(screen.getByTestId('admin-login-submit'));
    await waitFor(() => expect(screen.getByTestId('admin-redirected')).toBeInTheDocument());
    expect(EMPLOYEE_USER.role).toBe('employee');
  });
});
