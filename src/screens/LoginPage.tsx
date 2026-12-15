import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { useToast } from '../components/Toast';
import { login } from '../domain/session';

/**
 * E1 — Employee login (FR1.1-FR1.2): a single identifier field accepting
 * employeeId or email + password. 401 and 429 surface as toasts; success
 * redirects to /rooms. "Forgot password" is out of scope for v1 (mockup).
 */
export function LoginPage(): JSX.Element {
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
      navigate('/rooms', { replace: true });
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
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div
        data-testid="login-card"
        className="w-full max-w-md rounded-lg bg-white p-8 shadow-md"
      >
        <h1 className="mb-6 text-center text-xl font-semibold text-gray-900">Sign In</h1>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" aria-live="polite">
          <Input
            label="Employee ID or email"
            testId="login-identifier"
            name="identifier"
            autoComplete="username email"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            required
          />
          <Input
            label="Password"
            testId="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <Button
            type="submit"
            testId="login-submit"
            loading={loading}
            size="lg"
            className="w-full"
          >
            {loading ? 'Signing in…' : 'Sign In'}
          </Button>
        </form>
      </div>
    </div>
  );
}
