import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastProvider, useToast } from './Toast';

function TestHost(): JSX.Element {
  const { showToast } = useToast();
  return (
    <>
      <button type="button" onClick={() => showToast({ type: 'error', message: 'boom' })}>
        error
      </button>
      <button
        type="button"
        onClick={() => showToast({ type: 'success', message: 'Booking confirmed!' })}
      >
        success
      </button>
    </>
  );
}

describe('Toast (Design System, FR9.2)', () => {
  it('renders a success toast with its message', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <TestHost />
      </ToastProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'success' }));
    expect(screen.getByTestId('toast-success')).toHaveTextContent('Booking confirmed!');
    expect(screen.getByTestId('toast-success')).toHaveAttribute('role', 'status');
  });

  it('announces errors assertively (role=alert, NFR3.2)', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <TestHost />
      </ToastProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'error' }));
    expect(screen.getByTestId('toast-error')).toHaveAttribute('role', 'alert');
  });

  it('keeps at most 3 visible toasts (the oldest drops)', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <TestHost />
      </ToastProvider>,
    );
    for (let i = 0; i < 4; i++) {
      await user.click(screen.getByRole('button', { name: 'success' }));
    }
    expect(screen.getAllByTestId('toast-success')).toHaveLength(3);
  });

  it('auto-dismisses after 5 seconds (pausable on hover)', () => {
    vi.useFakeTimers();
    try {
      render(
        <ToastProvider>
          <TestHost />
        </ToastProvider>,
      );
      act(() => {
        fireEvent.click(screen.getByRole('button', { name: 'success' }));
      });
      expect(screen.getAllByTestId('toast-success')).toHaveLength(1);
      act(() => {
        vi.advanceTimersByTime(4_000);
      });
      expect(screen.getAllByTestId('toast-success')).toHaveLength(1);
      // Hovering pauses the auto-dismiss timer.
      act(() => {
        fireEvent.mouseEnter(screen.getByTestId('toast-success'));
      });
      act(() => {
        vi.advanceTimersByTime(6_000);
      });
      expect(screen.getAllByTestId('toast-success')).toHaveLength(1);
      act(() => {
        fireEvent.mouseLeave(screen.getByTestId('toast-success'));
      });
      act(() => {
        vi.advanceTimersByTime(5_000);
      });
      expect(screen.queryByTestId('toast-success')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
