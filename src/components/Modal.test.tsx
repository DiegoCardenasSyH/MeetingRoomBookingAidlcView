import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Modal } from './Modal';

describe('Modal (Design System, NFR3.2)', () => {
  it('renders a labelled dialog and closes through the close button', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <Modal title="Create booking" onClose={onClose}>
        <p>Content</p>
      </Modal>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Create booking' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    await user.click(screen.getByTestId('modal-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes with ESC', () => {
    const onClose = vi.fn();
    render(
      <Modal title="Cancel booking" onClose={onClose}>
        <p>Content</p>
      </Modal>,
    );
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('traps focus: Tab from the last focusable wraps to the first', () => {
    const onClose = vi.fn();
    render(
      <>
        <button type="button">outside trigger</button>
        <Modal title="Trapped" onClose={onClose}>
          <button type="button" data-testid="first">
            First
          </button>
          <button type="button" data-testid="second">
            Second
          </button>
        </Modal>
      </>,
    );
    // Initial focus lands on the first focusable element of the dialog
    // (skipping the close button, per the mockup's "first editable field").
    expect(screen.getByTestId('first')).toHaveFocus();
    const closeBtn = screen.getByTestId('modal-close');
    const first = screen.getByTestId('first');
    const second = screen.getByTestId('second');
    // Tab from the last focusable wraps to the first (the close button).
    second.focus();
    fireEvent.keyDown(second, { key: 'Tab' });
    expect(closeBtn).toHaveFocus();
    // Shift+Tab from the first focusable wraps to the last.
    fireEvent.keyDown(closeBtn, { key: 'Tab', shiftKey: true });
    expect(second).toHaveFocus();
    // Mid-list Tab is left to the browser; the trap only owns the boundaries,
    // and the outside trigger is never reachable through them.
    first.focus();
    fireEvent.keyDown(first, { key: 'Tab' });
    expect(first).toHaveFocus();
    expect(screen.getByRole('button', { name: 'outside trigger' })).not.toHaveFocus();
  });

  it('closes when the overlay itself is clicked', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <Modal title="Overlay" onClose={onClose}>
        <p>Content</p>
      </Modal>,
    );
    await user.click(screen.getByTestId('modal-overlay'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
