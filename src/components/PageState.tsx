/*
 * PageState — estados transversales de pantalla (FR10.2):
 * carga (spinner), vacío y error con mensaje amable de la API.
 */
import type { ReactNode } from 'react';
import { Icon } from './Icon';

export interface PageStateProps {
  variant: 'loading' | 'empty' | 'error';
  title: string;
  text?: string;
  icon?: string;
  action?: ReactNode;
  testId?: string;
}

export function PageState({ variant, title, text, icon, action, testId }: PageStateProps) {
  const defaultIcon = variant === 'loading' ? 'progress_activity' : variant === 'error' ? 'error' : 'search_off';
  const classes =
    variant === 'error' ? 'state-block state-block-error' : 'state-block';
  const iconClass = variant === 'error' ? 'c-error' : 'c-muted';
  return (
    <div className={classes} data-testid={testId} role={variant === 'error' ? 'alert' : undefined}>
      <Icon
        name={icon ?? defaultIcon}
        size={32}
        className={variant === 'loading' ? 'spinner' : iconClass}
      />
      <h2 className="state-title c-on-surface" style={{ margin: 0 }}>
        {title}
      </h2>
      {text ? <p className="state-text" style={{ margin: 0 }}>{text}</p> : null}
      {action}
    </div>
  );
}

/** Bloque de error con el mensaje de la API (RFC 7807 → texto amable). */
export function ErrorAlert({ message, testId }: { message: string; testId?: string }) {
  return (
    <div className="alert alert-error" role="alert" data-testid={testId}>
      <Icon name="error" size={20} className="c-error" />
      <div className="t-body-md c-on-error-container">
        <p className="t-label-lg c-on-error-container" style={{ margin: 0 }}>No se pudo completar la operación</p>
        <p style={{ margin: '2px 0 0' }}>{message}</p>
      </div>
    </div>
  );
}

/** Toast de confirmación (éxito) en flujo, dentro del contenido. */
export function Toast({
  message,
  testId,
  variant = 'success',
}: {
  message: string;
  testId?: string;
  variant?: 'success' | 'warning';
}) {
  const classes = `toast toast-${variant}`;
  const iconName = variant === 'success' ? 'check_circle' : 'schedule';
  const iconClass = variant === 'success' ? 'c-success' : 'c-warning';
  return (
    <div className={classes} role="status" data-testid={testId}>
      <Icon name={iconName} size={18} className={iconClass} />
      <span>{message}</span>
    </div>
  );
}
