import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes, SessionProvider } from '../App';
import { ToastProvider } from '../components/Toast';
import { installFetchMock, jsonResponse } from '../../tests/fetchMock';
import {
  ADMIN_USER,
  BUSINESS_HOURS,
  HOLIDAY_LIST,
  LOGIN_SUCCESS,
  ROOM_LIST_ONE_PAGE,
} from '../../tests/fixtures/api';
import { login, logout } from '../domain/session';

/** Boots the real route tree inside MemoryRouter for guard tests. */
function renderApp(path: string): void {
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={[path]}>
        <SessionProvider>
          <AppRoutes />
        </SessionProvider>
      </MemoryRouter>
    </ToastProvider>,
  );
}

/** Answers the config/rooms endpoints any portal page needs. */
function mockPortalBackend(): void {
  installFetchMock((url) => {
    const path = url.replace(/^\/api/, '');
    if (path.startsWith('/config/business-hours/holidays')) {
      return jsonResponse(200, HOLIDAY_LIST);
    }
    if (path.startsWith('/config/business-hours')) {
      return jsonResponse(200, BUSINESS_HOURS);
    }
    if (path.startsWith('/rooms')) {
      return jsonResponse(200, ROOM_LIST_ONE_PAGE);
    }
    return jsonResponse(404, {});
  });
}

describe('route guards by role (FR9.3, ASM3)', () => {
  beforeEach(() => {
    logout();
  });

  afterEach(() => {
    logout();
  });

  it('a signed-out user hitting /rooms is redirected to /login (FR9.3)', async () => {
    mockPortalBackend();
    renderApp('/rooms');
    await waitFor(() => expect(screen.getByTestId('login-card')).toBeInTheDocument());
  });

  it('an employee navigating to /admin/* is redirected with access-denied feedback (FR9.3, ASM3)', async () => {
    installFetchMock((url) => {
      const path = url.replace(/^\/api/, '');
      if (path === '/auth/login') {
        return jsonResponse(200, LOGIN_SUCCESS);
      }
      if (path.startsWith('/config/business-hours/holidays')) {
        return jsonResponse(200, HOLIDAY_LIST);
      }
      if (path.startsWith('/config/business-hours')) {
        return jsonResponse(200, BUSINESS_HOURS);
      }
      if (path.startsWith('/rooms')) {
        return jsonResponse(200, ROOM_LIST_ONE_PAGE);
      }
      return jsonResponse(404, {});
    });
    await login('EMP-1', 'pw');
    mockPortalBackend();
    // The employee opens an admin URL directly (ASM3): redirect + feedback,
    // without any admin API call for the blocked page.
    renderApp('/admin/rooms');
    await waitFor(() => expect(screen.getByTestId('employee-header')).toBeInTheDocument());
    expect(await screen.findByTestId('toast-error')).toHaveTextContent('Access denied');
    expect(screen.queryByTestId('admin-sidebar')).not.toBeInTheDocument();
  });

  it('an admin is allowed under /admin/* and sees the admin layout (FR9.3)', async () => {
    installFetchMock((url) => {
      const path = url.replace(/^\/api/, '');
      if (path === '/auth/login') {
        return jsonResponse(200, { ...LOGIN_SUCCESS, user: ADMIN_USER });
      }
      if (path.startsWith('/config/business-hours/holidays')) {
        return jsonResponse(200, HOLIDAY_LIST);
      }
      if (path.startsWith('/config/business-hours')) {
        return jsonResponse(200, BUSINESS_HOURS);
      }
      if (path.startsWith('/rooms')) {
        return jsonResponse(200, ROOM_LIST_ONE_PAGE);
      }
      return jsonResponse(404, {});
    });
    await login('EMP-9', 'pw');
    renderApp('/admin/rooms');
    await waitFor(() => expect(screen.getByTestId('admin-sidebar')).toBeInTheDocument());
  });

  it('unauthenticated /admin/login renders the admin login screen', async () => {
    renderApp('/admin/login');
    expect(screen.getByTestId('admin-login-heading')).toBeInTheDocument();
  });
});
