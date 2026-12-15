import type { ButtonHTMLAttributes, ReactNode } from 'react';

/**
 * Design System button (mockup "Buttons"): primary/secondary/destructive/ghost
 * variants, sm/md/lg sizes, loading state. Every button carries a
 * `data-testid` (stage rule: every interactive element is test-addressable).
 */

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'destructive' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  /** data-testid; every interactive element carries one (stage rule). */
  testId?: string;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary: 'bg-primary text-white hover:bg-primary-dark',
  secondary: 'border border-primary text-primary hover:bg-primary-tint',
  destructive: 'bg-error text-white hover:brightness-90',
  ghost: 'text-secondary hover:bg-gray-100',
};

const SIZE_CLASSES: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'h-8 px-3 text-sm',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-6 text-base',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  testId = 'button',
  disabled,
  children,
  className = '',
  ...rest
}: ButtonProps): JSX.Element {
  return (
    <button
      {...rest}
      data-testid={testId}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
    >
      {loading ? (
        <span
          aria-hidden="true"
          data-testid={`${testId}-spinner`}
          className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
        />
      ) : null}
      {children}
    </button>
  );
}
