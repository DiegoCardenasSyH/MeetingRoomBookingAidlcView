import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { useToast } from '../../components/Toast';
import { login } from '../../domain/session';

/**
 * A1 — Admin login (FR1.1, mockup A1): separate admin layout with the
 * "Admin Sign In" heading; the same POST /auth/login powers it; success
 * redirects to /admin/rooms.
 */
export function AdminLoginPage(): JSX.Element {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (loading) {
      return;
    }
    setLoading(true);
    try {
      await login(identifier, password);
      navigate('/admin/rooms', { replace: true });
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        showToast({ type: 'error', message: 'Invalid credentials' });
      } else if (cause instanceof ApiError && cause.status === 429) {
        showToast({ type: 'error', message: 'Too many attempts, try again later' });
      } else {
        showToast({ type: 'error', message: 'Sign in failed. Please try again.' });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-900 px-4">
      <div data-testid="admin-login-card" className="w-full max-w-md rounded-lg bg-white p-8 shadow-xl">
        <h1 className="mb-6 text-center text-xl font-semibold text-gray-900" data-testid="admin-login-heading">
          Admin Sign In
        </h1>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" aria-live="polite">
          <Input
            label="Admin ID or email"
            testId="admin-login-identifier"
            name="identifier"
            autoComplete="username email"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            required
          />
          <Input
            label="Password"
            testId="admin-login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <Button type="submit" testId="admin-login-submit" loading={loading} size="lg" className="w-full">
            {loading ? 'Signing in…' : 'Sign In'}
          </Button>
        </form>
      </div>
    </div>
  );
}
