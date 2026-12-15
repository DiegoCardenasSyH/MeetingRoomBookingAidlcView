import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button } from './Button';
import { Input } from './Input';
import { Select } from './Select';

describe('Button (Design System)', () => {
  it('renders the happy path with its variant and fires onClick', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(
      <Button variant="primary" onClick={onClick} testId="save-btn">
        Save
      </Button>,
    );
    const button = screen.getByTestId('save-btn');
    expect(button).toHaveTextContent('Save');
    expect(button).toHaveClass('bg-primary');
    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('disables interaction and shows the spinner while loading', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(
      <Button loading testId="loading-btn">
        Booking…
      </Button>,
    );
    const button = screen.getByTestId('loading-btn');
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByTestId('loading-btn-spinner')).toBeInTheDocument();
    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('renders the destructive variant used by confirmations', () => {
    render(
      <Button variant="destructive" testId="delete-btn">
        Yes, Cancel
      </Button>,
    );
    expect(screen.getByTestId('delete-btn')).toHaveClass('bg-error');
  });
});

describe('Input (Design System)', () => {
  it('binds the visible label, helper text and keyboard input', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Input label="Employee ID or email" testId="identifier" onChange={onChange} />);
    const input = screen.getByTestId('identifier');
    expect(screen.getByLabelText('Employee ID or email')).toBe(input);
    await user.type(input, 'EMP-1');
    expect(onChange).toHaveBeenCalled();
  });

  it('announces inline errors via aria-live and marks aria-invalid', () => {
    render(<Input label="Start time" error="End time must be after start time" testId="start" />);
    const error = screen.getByTestId('start-error');
    expect(error).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByTestId('start')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('start')).toHaveAccessibleDescription('End time must be after start time');
  });
});

describe('Select (Design System)', () => {
  it('renders labeled options and reports the chosen value', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Select
        label="Status"
        testId="status-select"
        options={[
          { value: 'active', label: 'Active' },
          { value: 'deactivated', label: 'Inactive' },
        ]}
        onChange={onChange}
      />,
    );
    const select = screen.getByTestId('status-select');
    expect(select).toHaveValue('active');
    await user.selectOptions(select, 'deactivated');
    expect(onChange).toHaveBeenCalledWith('deactivated');
  });
});
