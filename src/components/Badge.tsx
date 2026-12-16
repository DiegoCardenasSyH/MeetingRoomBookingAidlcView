/*
 * Badge — píldora de estado del design system (Disponible/Ocupada,
 * Confirmada/En curso/Cancelada, Creación/Cancelación, Activa/Inactiva).
 */
import type { ReactNode } from 'react';
import { Icon } from './Icon';

export type BadgeVariant = 'success' | 'error' | 'warning' | 'neutral';

const BADGE_ICONS: Record<BadgeVariant, Record<string, string>> = {
  success: { 'check_circle': 'check_circle', 'add_circle': 'add_circle' },
  error: { block: 'block', cancel: 'cancel' },
  warning: { schedule: 'schedule' },
  neutral: { pause_circle: 'pause_circle' },
};

export interface BadgeProps {
  variant: BadgeVariant;
  icon?: string;
  children: ReactNode;
  small?: boolean;
  testId?: string;
}

export function Badge({ variant, icon, children, small = false, testId }: BadgeProps) {
  const iconName = icon ?? BADGE_ICONS[variant][Object.keys(BADGE_ICONS[variant])[0]];
  const classes = ['badge', `badge-${variant}`, small ? 'badge-sm' : ''].filter(Boolean).join(' ');
  return (
    <span className={classes} role="status" data-testid={testId}>
      <Icon name={iconName} size={small ? 14 : 14} />
      <span>{children}</span>
    </span>
  );
}
